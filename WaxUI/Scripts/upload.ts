/* WaxUploadQueue browser support, loaded through WaxModulePaths.Upload.
 *
 * Files go straight from the browser to the URLs the app hands out, so their bytes never
 * pass through the Blazor connection. .NET only sees names, sizes, progress and results:
 * it decides what may upload and when, and this module holds the File objects and sends.
 *
 * A target with a partSize is sent as parallel parts, each to its own URL. Parts retry on
 * their own, so a dropped connection costs one part and not the whole file.
 */

import { attachDropTarget, detachDropTarget } from "./dropzone";
import { type DotNetCallback, on } from "./shared/dom";

export interface WaxUploadTargetOptions {
    url: string | null;
    method: string;
    headers: Record<string, string> | null;
    withCredentials: boolean;
    partSize: number;
    partUrls: string[] | null;
    partConcurrency: number;
    retries: number;
}

interface QueueState {
    dotnet: DotNetCallback;
    files: Map<number, File>;
    active: Map<number, AbortController>;
    removers: (() => void)[];
    nextId: number;
}

interface SendResult {
    etag: string | null;
    body: string;
}

/** Interop messages to .NET are capped at 32 KB by default, so long file lists go in batches. */
const FILES_PER_MESSAGE = 40;
const PROGRESS_INTERVAL = 250;
const MAX_BODY = 4096;

export const RETRY_BASE_MS = 500;

const queues = new WeakMap<HTMLElement, QueueState>();

export class UploadError extends Error {
    constructor(message: string, readonly retryable: boolean) {
        super(message);
        this.name = "UploadError";
    }
}

export function isRetryableStatus(status: number): boolean {
    return status === 0 || status === 408 || status === 429 || status >= 500;
}

/** Byte ranges of the parts; an empty file is still one (empty) part. */
export function partRanges(size: number, partSize: number): [number, number][] {
    const ranges: [number, number][] = [];
    let from = 0;
    do {
        const to = Math.min(size, from + partSize);
        ranges.push([from, to]);
        from = to;
    } while (from < size);
    return ranges;
}

function abortError(): DOMException {
    return new DOMException("The upload was cancelled.", "AbortError");
}

/** XMLHttpRequest rather than fetch: only it reports upload progress. */
function send(
    url: string,
    body: Blob,
    options: WaxUploadTargetOptions,
    signal: AbortSignal,
    onProgress: (loaded: number) => void,
): Promise<SendResult> {
    return new Promise((resolve, reject) => {
        if (signal.aborted) {
            reject(abortError());
            return;
        }

        const xhr = new XMLHttpRequest();
        const abort = (): void => xhr.abort();
        const finish = (work: () => void): void => {
            signal.removeEventListener("abort", abort);
            work();
        };

        xhr.open(options.method, url);
        xhr.withCredentials = options.withCredentials;
        for (const [name, value] of Object.entries(options.headers ?? {})) xhr.setRequestHeader(name, value);

        xhr.upload.addEventListener("progress", (e) => onProgress(e.loaded));
        xhr.addEventListener("load", () => finish(() => {
            if (xhr.status >= 200 && xhr.status < 300) {
                resolve({ etag: xhr.getResponseHeader("ETag"), body: xhr.responseText.slice(0, MAX_BODY) });
            } else {
                reject(new UploadError(`The server answered ${xhr.status}.`, isRetryableStatus(xhr.status)));
            }
        }));
        xhr.addEventListener("error", () => finish(() => reject(new UploadError("The connection failed.", true))));
        xhr.addEventListener("abort", () => finish(() => reject(abortError())));

        signal.addEventListener("abort", abort);
        xhr.send(body);
    });
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
        const abort = (): void => {
            clearTimeout(timer);
            reject(abortError());
        };
        const timer = setTimeout(() => {
            signal.removeEventListener("abort", abort);
            resolve();
        }, ms);
        signal.addEventListener("abort", abort, { once: true });
    });
}

/** Runs work, retrying temporary failures with exponential backoff. */
export async function withRetry<T>(work: () => Promise<T>, retries: number, signal: AbortSignal, attempt = 0): Promise<T> {
    try {
        return await work();
    } catch (error) {
        if (attempt >= retries || !(error instanceof UploadError) || !error.retryable) throw error;

        // Jitter keeps parallel parts from all retrying at the same moment.
        await wait(RETRY_BASE_MS * 2 ** attempt * (0.75 + Math.random() / 2), signal);
        return withRetry(work, retries, signal, attempt + 1);
    }
}

async function upload(
    file: File,
    options: WaxUploadTargetOptions,
    signal: AbortSignal,
    onProgress: (loaded: number) => void,
    onPart: (number: number, etag: string | null) => Promise<unknown>,
): Promise<string> {
    if (options.partSize <= 0) {
        if (!options.url) throw new UploadError("The upload has no URL.", false);
        const url = options.url;
        return (await withRetry(() => send(url, file, options, signal, onProgress), options.retries, signal)).body;
    }

    const ranges = partRanges(file.size, options.partSize);
    const urls = options.partUrls ?? [];
    if (urls.length !== ranges.length) {
        throw new UploadError(`The upload needs ${ranges.length} part URLs but got ${urls.length}.`, false);
    }

    const loaded: number[] = ranges.map(() => 0);
    let total = 0;
    const report = (index: number, value: number): void => {
        total += value - loaded[index];
        loaded[index] = value;
        onProgress(total);
    };

    let next = 0;
    const worker = async (): Promise<void> => {
        const index = next++;
        if (index >= ranges.length) return;

        const [from, to] = ranges[index];
        const result = await withRetry(
            () => send(urls[index], file.slice(from, to), options, signal, (value) => report(index, value)),
            options.retries,
            signal,
        );
        report(index, to - from);
        await onPart(index + 1, result.etag);
        await worker();
    };

    await Promise.all(Array.from({ length: Math.min(Math.max(1, options.partConcurrency), ranges.length) }, worker));
    return "";
}

async function addFiles(state: QueueState, files: File[]): Promise<void> {
    const added = files.map((file) => {
        const id = state.nextId++;
        state.files.set(id, file);
        return { id, name: file.name, contentType: file.type, size: file.size };
    });

    const batches: (typeof added)[] = [];
    for (let i = 0; i < added.length; i += FILES_PER_MESSAGE) batches.push(added.slice(i, i + FILES_PER_MESSAGE));
    await batches.reduce<Promise<unknown>>(
        (previous, batch) => previous.then(() => state.dotnet.invokeMethodAsync("OnFilesAdded", batch)),
        Promise.resolve(),
    );
}

export function attach(root: HTMLElement, dotnet: DotNetCallback): void {
    detach(root);

    const state: QueueState = { dotnet, files: new Map(), active: new Map(), removers: [], nextId: 1 };
    queues.set(root, state);

    const input = root.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) return;

    // Dropped files are put into the input too (see dropzone.ts), so this is the only way in.
    on(input, "change", () => {
        const files = Array.from(input.files ?? []);
        input.value = "";
        if (files.length > 0) void addFiles(state, files);
    }, state.removers);
}

export function setDropTarget(root: HTMLElement, zone: HTMLElement, enabled: boolean): void {
    const state = queues.get(root);
    if (state && enabled) attachDropTarget(zone, state.dotnet, Number.MAX_SAFE_INTEGER);
    else detachDropTarget(zone);
}

/** Starts sending a file and returns at once; progress and the outcome are reported to .NET. */
export function start(root: HTMLElement, id: number, options: WaxUploadTargetOptions): void {
    const state = queues.get(root);
    if (!state) return;

    const { dotnet } = state;
    const file = state.files.get(id);
    if (!file) {
        void dotnet.invokeMethodAsync("OnUploadFinished", id, "The file is no longer available.", null);
        return;
    }

    const controller = new AbortController();
    state.active.set(id, controller);

    let reported = 0;
    const onProgress = (loaded: number): void => {
        const now = performance.now();
        if (now - reported < PROGRESS_INTERVAL) return;
        reported = now;
        void dotnet.invokeMethodAsync("OnUploadProgress", id, Math.min(loaded, file.size));
    };
    const onPart = (number: number, etag: string | null): Promise<unknown> =>
        dotnet.invokeMethodAsync("OnPartUploaded", id, number, etag);

    const run = async (): Promise<void> => {
        let error: string | null = null;
        let body: string | null = null;
        try {
            body = await upload(file, options, controller.signal, onProgress, onPart);
        } catch (e) {
            // Cancelled from .NET, which has already updated the item.
            if (controller.signal.aborted) return;
            // One part failed for good: stop the others.
            controller.abort();
            error = e instanceof Error ? e.message : "The upload failed.";
        } finally {
            if (state.active.get(id) === controller) state.active.delete(id);
        }

        await dotnet.invokeMethodAsync("OnUploadFinished", id, error, body);
    };

    // Rejects only when the circuit is gone, and then there is nobody left to tell.
    run().catch(() => undefined);
}

export function cancel(root: HTMLElement, id: number): void {
    const state = queues.get(root);
    state?.active.get(id)?.abort();
    state?.active.delete(id);
}

/** Cancels the upload if it runs and lets go of the file. */
export function discard(root: HTMLElement, id: number): void {
    cancel(root, id);
    queues.get(root)?.files.delete(id);
}

export function openPicker(root: HTMLElement): void {
    root.querySelector<HTMLInputElement>('input[type="file"]')?.click();
}

export function detach(root: HTMLElement): void {
    const state = queues.get(root);
    if (!state) return;

    queues.delete(root);
    for (const controller of state.active.values()) controller.abort();
    for (const remove of state.removers) remove();
}
