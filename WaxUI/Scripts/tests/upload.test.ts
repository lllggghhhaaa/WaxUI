import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { attach, cancel, detach, partRanges, start, UploadError, type WaxUploadTargetOptions, withRetry } from "../upload";

/** Stands in for XMLHttpRequest; each test decides how requests end. */
class FakeXhr extends EventTarget {
    static requests: FakeXhr[] = [];
    static respond: (xhr: FakeXhr) => void = (xhr) => xhr.finish(200);

    upload = new EventTarget();
    status = 0;
    responseText = "";
    withCredentials = false;
    headers: Record<string, string> = {};
    url = "";
    body: Blob | null = null;

    open(_method: string, url: string): void { this.url = url; }
    setRequestHeader(name: string, value: string): void { this.headers[name] = value; }
    getResponseHeader(): string { return `"${this.url}"`; }
    abort(): void { this.dispatchEvent(new Event("abort")); }
    send(body: Blob): void {
        this.body = body;
        FakeXhr.requests.push(this);
        FakeXhr.respond(this);
    }
    finish(status: number): void {
        this.status = status;
        queueMicrotask(() => this.dispatchEvent(new Event("load")));
    }
}

const target: WaxUploadTargetOptions = {
    url: "/up", method: "PUT", headers: null, withCredentials: false,
    partSize: 0, partUrls: null, partConcurrency: 2, retries: 0,
};

describe("partRanges()", () => {
    it("covers the file without gaps and keeps the short last part", () => {
        expect(partRanges(10, 4)).toEqual([[0, 4], [4, 8], [8, 10]]);
    });

    it("adds no empty part when the size divides evenly", () => {
        expect(partRanges(8, 4)).toEqual([[0, 4], [4, 8]]);
    });

    it("gives an empty file one part", () => {
        expect(partRanges(0, 4)).toEqual([[0, 0]]);
    });
});

describe("withRetry()", () => {
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());

    it("repeats temporary failures until one succeeds", async () => {
        const work = vi.fn<() => Promise<string>>()
            .mockRejectedValueOnce(new UploadError("503", true))
            .mockResolvedValue("ok");
        const result = withRetry(work, 3, new AbortController().signal);
        await vi.runAllTimersAsync();
        expect(await result).toBe("ok");
        expect(work).toHaveBeenCalledTimes(2);
    });

    it("gives up at once on a permanent failure", async () => {
        const work = vi.fn<() => Promise<string>>().mockRejectedValue(new UploadError("403", false));
        await expect(withRetry(work, 3, new AbortController().signal)).rejects.toThrow("403");
        expect(work).toHaveBeenCalledTimes(1);
    });
});

describe("upload queue", () => {
    let root: HTMLElement;
    let calls: [string, ...unknown[]][];
    const dotnet = {
        invokeMethodAsync: (name: string, ...args: unknown[]): Promise<unknown> => {
            calls.push([name, ...args]);
            return Promise.resolve();
        },
    };
    const named = (name: string): [string, ...unknown[]][] => calls.filter((call) => call[0] === name);

    function pick(...files: File[]): void {
        const input = root.querySelector("input")!;
        Object.defineProperty(input, "files", { configurable: true, value: files });
        input.dispatchEvent(new Event("change"));
    }

    beforeEach(() => {
        calls = [];
        FakeXhr.requests = [];
        FakeXhr.respond = (xhr) => xhr.finish(200);
        vi.stubGlobal("XMLHttpRequest", FakeXhr);
        document.body.innerHTML = '<div><input type="file" multiple></div>';
        root = document.body.firstElementChild as HTMLElement;
        attach(root, dotnet);
    });

    afterEach(() => {
        detach(root);
        vi.unstubAllGlobals();
    });

    it("announces long lists in batches", async () => {
        pick(...Array.from({ length: 90 }, (_, i) => new File(["x"], `${i}.txt`)));
        await vi.waitFor(() => expect(named("OnFilesAdded")).toHaveLength(3));
        expect(named("OnFilesAdded").flatMap((call) => call[1])).toHaveLength(90);
    });

    it("sends the whole file and reports success", async () => {
        pick(new File(["hello"], "a.txt"));
        start(root, 1, { ...target, headers: { "Content-Type": "text/plain" } });
        await vi.waitFor(() => expect(named("OnUploadFinished")).toEqual([["OnUploadFinished", 1, null, ""]]));
        expect(FakeXhr.requests[0].body?.size).toBe(5);
        expect(FakeXhr.requests[0].headers["Content-Type"]).toBe("text/plain");
    });

    it("sends each part to its own URL and reports every ETag", async () => {
        pick(new File(["0123456789"], "a.bin"));
        start(root, 1, { ...target, partSize: 4, partUrls: ["/1", "/2", "/3"] });
        await vi.waitFor(() => expect(named("OnUploadFinished")).toHaveLength(1));
        expect(FakeXhr.requests.map((r) => [r.url, r.body?.size])).toEqual([["/1", 4], ["/2", 4], ["/3", 2]]);
        expect(named("OnPartUploaded").map((c) => c.slice(2))).toEqual([[1, '"/1"'], [2, '"/2"'], [3, '"/3"']]);
    });

    it("fails without sending when the number of part URLs is wrong", async () => {
        pick(new File(["0123456789"], "a.bin"));
        start(root, 1, { ...target, partSize: 4, partUrls: ["/1"] });
        await vi.waitFor(() => expect(named("OnUploadFinished")[0][2]).toContain("3 part URLs"));
        expect(FakeXhr.requests).toHaveLength(0);
    });

    it("reports a refused upload once, even when other parts are still running", async () => {
        FakeXhr.respond = (xhr) => { if (xhr.url === "/2") xhr.finish(403); };
        pick(new File(["0123456789"], "a.bin"));
        start(root, 1, { ...target, partSize: 4, partUrls: ["/1", "/2", "/3"] });
        await vi.waitFor(() => expect(named("OnUploadFinished")).toHaveLength(1));
        expect(named("OnUploadFinished")[0][2]).toContain("403");
        expect(FakeXhr.requests).toHaveLength(2);
    });

    it("stays silent about a cancelled upload", async () => {
        FakeXhr.respond = () => undefined;
        pick(new File(["hello"], "a.txt"));
        start(root, 1, target);
        await vi.waitFor(() => expect(FakeXhr.requests).toHaveLength(1));
        cancel(root, 1);
        await new Promise((resolve) => setTimeout(resolve, 10));
        expect(named("OnUploadFinished")).toHaveLength(0);
    });
});
