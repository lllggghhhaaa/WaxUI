import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { detach, sync, type WaxTooltipOptions } from "../tooltip";
import { setBox, setViewport } from "./geometry";

const options: WaxTooltipOptions = { placement: "top", offset: 6, delay: 300, disabled: false };

const pointer = (type: string, pointerType = "mouse"): PointerEvent => new PointerEvent(type, { pointerType });

describe("tooltip", () => {
    let trigger: HTMLElement;
    let panel: HTMLElement;

    beforeEach(() => {
        vi.useFakeTimers();
        setViewport(1024, 768);
        document.body.innerHTML = '<span><button>Save</button></span><span id="tip" hidden></span>';
        [trigger, panel] = Array.from(document.body.children) as HTMLElement[];
        setBox(trigger, { left: 100, top: 100, width: 50, height: 20 });
        setBox(panel, { left: 0, top: 0, width: 80, height: 24 });
        sync(trigger, panel, options);
    });

    afterEach(() => {
        detach(panel);
        vi.useRealTimers();
    });

    it("shows above the trigger after the delay", () => {
        trigger.dispatchEvent(pointer("pointerenter"));
        vi.advanceTimersByTime(299);
        expect(panel.hidden).toBe(true);
        vi.advanceTimersByTime(1);
        expect(panel.hidden).toBe(false);
        expect([panel.style.left, panel.style.top]).toEqual(["85px", "70px"]);
    });

    it("stays open while the pointer moves onto the tooltip", () => {
        trigger.dispatchEvent(pointer("pointerenter"));
        vi.advanceTimersByTime(300);
        trigger.dispatchEvent(pointer("pointerleave"));
        panel.dispatchEvent(pointer("pointerenter"));
        vi.advanceTimersByTime(1000);
        expect(panel.hidden).toBe(false);
        panel.dispatchEvent(pointer("pointerleave"));
        vi.advanceTimersByTime(100);
        expect(panel.hidden).toBe(true);
    });

    it("closes on Escape without passing the key on", () => {
        trigger.dispatchEvent(pointer("pointerenter"));
        vi.advanceTimersByTime(300);
        const key = new KeyboardEvent("keydown", { key: "Escape", cancelable: true, bubbles: true });
        document.body.dispatchEvent(key);
        expect(panel.hidden).toBe(true);
        expect(key.defaultPrevented).toBe(true);
    });

    it("ignores touch and disabled tooltips", () => {
        trigger.dispatchEvent(pointer("pointerenter", "touch"));
        vi.advanceTimersByTime(1000);
        expect(panel.hidden).toBe(true);

        sync(trigger, panel, { ...options, disabled: true });
        trigger.dispatchEvent(pointer("pointerenter"));
        vi.advanceTimersByTime(1000);
        expect(panel.hidden).toBe(true);
    });

    it("describes an element that replaces the focusable one without another sync", async () => {
        trigger.innerHTML = "<a href='/'>Open</a>";
        await Promise.resolve();
        expect(trigger.querySelector("a")!.getAttribute("aria-describedby")).toBe("tip");

        detach(panel);
        trigger.innerHTML = "<button>Save</button>";
        await Promise.resolve();
        expect(trigger.querySelector("button")!.hasAttribute("aria-describedby")).toBe(false);
    });

    it("describes the focusable element and takes the description back when disabled", () => {
        const button = trigger.querySelector("button")!;
        expect(button.getAttribute("aria-describedby")).toBe("tip");
        sync(trigger, panel, { ...options, disabled: true });
        expect(button.hasAttribute("aria-describedby")).toBe(false);
    });
});
