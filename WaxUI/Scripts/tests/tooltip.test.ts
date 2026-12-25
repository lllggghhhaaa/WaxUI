import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../tooltip";
import { setBox, setViewport } from "./geometry";

const pointer = (type: string, init: PointerEventInit = {}): PointerEvent =>
    new PointerEvent(type, { pointerType: "mouse", bubbles: true, ...init });

function pressEscape(): KeyboardEvent {
    const key = new KeyboardEvent("keydown", { key: "Escape", cancelable: true, bubbles: true });
    document.body.dispatchEvent(key);
    return key;
}

/** Lets the module's observer see the last DOM changes. */
const rendered = (): Promise<void> => Promise.resolve();

describe("tooltip", () => {
    let trigger: HTMLElement;
    let panel: HTMLElement;
    let button: HTMLElement;

    beforeEach(async () => {
        vi.useFakeTimers();
        setViewport(1024, 768);
        document.body.innerHTML = '<span data-wax-tooltip="top 6 300"><button><i></i>Save</button></span><span id="tip" role="tooltip" hidden></span>';
        [trigger, panel] = Array.from(document.body.children) as HTMLElement[];
        button = trigger.querySelector("button")!;
        setBox(trigger, { left: 100, top: 100, width: 50, height: 20 });
        setBox(panel, { left: 0, top: 0, width: 80, height: 24 });
        await rendered();
    });

    afterEach(async () => {
        document.body.innerHTML = "";
        await rendered();
        vi.useRealTimers();
    });

    it("shows above the trigger after the delay", () => {
        button.dispatchEvent(pointer("pointerover"));
        vi.advanceTimersByTime(299);
        expect(panel.hidden).toBe(true);
        vi.advanceTimersByTime(1);
        expect(panel.hidden).toBe(false);
        expect([panel.style.left, panel.style.top]).toEqual(["85px", "70px"]);
    });

    it("doesn't restart the delay when the pointer moves inside the trigger", () => {
        button.dispatchEvent(pointer("pointerover"));
        vi.advanceTimersByTime(200);
        button.dispatchEvent(pointer("pointerout", { relatedTarget: button.firstElementChild }));
        button.firstElementChild!.dispatchEvent(pointer("pointerover", { relatedTarget: button }));
        vi.advanceTimersByTime(100);
        expect(panel.hidden).toBe(false);
    });

    it("stays open while the pointer moves onto the tooltip", () => {
        button.dispatchEvent(pointer("pointerover"));
        vi.advanceTimersByTime(300);
        button.dispatchEvent(pointer("pointerout", { relatedTarget: document.body }));
        panel.dispatchEvent(pointer("pointerover", { relatedTarget: document.body }));
        vi.advanceTimersByTime(1000);
        expect(panel.hidden).toBe(false);
        panel.dispatchEvent(pointer("pointerout", { relatedTarget: document.body }));
        vi.advanceTimersByTime(100);
        expect(panel.hidden).toBe(true);
    });

    it("closes on Escape without passing the key on", () => {
        button.dispatchEvent(pointer("pointerover"));
        vi.advanceTimersByTime(300);
        expect(pressEscape().defaultPrevented).toBe(true);
        expect(panel.hidden).toBe(true);
        expect(pressEscape().defaultPrevented).toBe(false);
    });

    it("ignores touch and disabled tooltips", async () => {
        button.dispatchEvent(pointer("pointerover", { pointerType: "touch" }));
        vi.advanceTimersByTime(1000);
        expect(panel.hidden).toBe(true);

        trigger.removeAttribute("data-wax-tooltip");
        await rendered();
        button.dispatchEvent(pointer("pointerover"));
        vi.advanceTimersByTime(1000);
        expect(panel.hidden).toBe(true);
    });

    it("closes and stops listening when it is disabled or removed while open", async () => {
        const removed = vi.spyOn(document, "removeEventListener");
        button.dispatchEvent(pointer("pointerover"));
        vi.advanceTimersByTime(300);
        trigger.removeAttribute("data-wax-tooltip");
        await rendered();
        expect(panel.hidden).toBe(true);
        expect(removed).toHaveBeenCalledTimes(1);

        trigger.setAttribute("data-wax-tooltip", "top 6 0");
        button.dispatchEvent(pointer("pointerover"));
        vi.advanceTimersByTime(0);
        expect(panel.hidden).toBe(false);
        document.body.innerHTML = "";
        await rendered();
        expect(removed).toHaveBeenCalledTimes(2);
        removed.mockRestore();
    });

    it("describes an element that replaces the focusable one", async () => {
        trigger.innerHTML = "<a href='/'>Open</a>";
        await rendered();
        expect(trigger.querySelector("a")!.getAttribute("aria-describedby")).toBe("tip");
    });

    it("describes the focusable element and takes the description back when disabled", async () => {
        expect(button.getAttribute("aria-describedby")).toBe("tip");
        trigger.removeAttribute("data-wax-tooltip");
        await rendered();
        expect(button.hasAttribute("aria-describedby")).toBe(false);
    });
});
