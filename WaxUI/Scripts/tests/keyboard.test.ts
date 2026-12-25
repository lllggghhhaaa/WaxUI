import { beforeEach, describe, expect, it } from "vitest";
import "../keyboard";

function press(target: HTMLElement, key: string, init: KeyboardEventInit = {}): KeyboardEvent {
    const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(event);
    return event;
}

describe("data-wax-keys", () => {
    let root: HTMLElement;
    let button: HTMLButtonElement;

    beforeEach(() => {
        document.body.innerHTML = "<div><button></button></div>";
        root = document.querySelector("div")!;
        button = document.querySelector("button")!;
    });

    it("prevents only the guarded keys", () => {
        root.dataset.waxKeys = "ArrowDown Space";

        expect(press(button, "ArrowDown").defaultPrevented).toBe(true);
        expect(press(button, " ").defaultPrevented).toBe(true);
        expect(press(button, "Tab").defaultPrevented).toBe(false);
        expect(press(document.body, "ArrowDown").defaultPrevented).toBe(false);
    });

    it("ignores modified keys", () => {
        root.dataset.waxKeys = "ArrowDown";
        expect(press(button, "ArrowDown", { ctrlKey: true }).defaultPrevented).toBe(false);
    });

    it("applies only while the 'when' selector matches", () => {
        root.dataset.waxKeys = "Escape";
        root.dataset.waxKeysWhen = "[aria-expanded='true']";

        button.setAttribute("aria-expanded", "false");
        expect(press(button, "Escape").defaultPrevented).toBe(false);

        button.setAttribute("aria-expanded", "true");
        expect(press(button, "Escape").defaultPrevented).toBe(true);
    });

    it("applies to the 'always' keys while the 'when' selector doesn't match", () => {
        root.dataset.waxKeys = "ArrowDown Home";
        root.dataset.waxKeysWhen = "[aria-expanded='true']";
        root.dataset.waxKeysAlways = "ArrowDown";

        expect(press(button, "ArrowDown").defaultPrevented).toBe(true);
        expect(press(button, "Home").defaultPrevented).toBe(false);
    });

    it("looks past an inner guard that doesn't handle the key", () => {
        root.dataset.waxKeys = "Escape";
        button.dataset.waxKeys = "Space";
        expect(press(button, "Escape").defaultPrevented).toBe(true);
    });

    it("has decided before other document listeners run", () => {
        root.dataset.waxKeys = "Escape";
        let prevented = false;
        const listener = (e: KeyboardEvent): void => { prevented = e.defaultPrevented; };
        document.addEventListener("keydown", listener);
        press(button, "Escape");
        document.removeEventListener("keydown", listener);
        expect(prevented).toBe(true);
    });
});
