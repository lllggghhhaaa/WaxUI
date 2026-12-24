import { beforeEach, describe, expect, it } from "vitest";
import { attachKeyGuard, detachKeyGuard } from "../keyboard";

function press(target: HTMLElement, key: string, init: KeyboardEventInit = {}): KeyboardEvent {
    const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(event);
    return event;
}

describe("attachKeyGuard()", () => {
    let root: HTMLElement;
    let button: HTMLButtonElement;

    beforeEach(() => {
        document.body.innerHTML = "";
        root = document.createElement("div");
        button = document.createElement("button");
        root.append(button);
        document.body.append(root);
    });

    it("prevents only the guarded keys", () => {
        attachKeyGuard(root, ["ArrowDown", " "], null);

        expect(press(button, "ArrowDown").defaultPrevented).toBe(true);
        expect(press(button, " ").defaultPrevented).toBe(true);
        expect(press(button, "Tab").defaultPrevented).toBe(false);
    });

    it("ignores modified keys", () => {
        attachKeyGuard(root, ["ArrowDown"], null);
        expect(press(button, "ArrowDown", { ctrlKey: true }).defaultPrevented).toBe(false);
    });

    it("applies only while the 'when' selector matches", () => {
        attachKeyGuard(root, ["Escape"], "[aria-expanded='true']");

        button.setAttribute("aria-expanded", "false");
        expect(press(button, "Escape").defaultPrevented).toBe(false);

        button.setAttribute("aria-expanded", "true");
        expect(press(button, "Escape").defaultPrevented).toBe(true);
    });

    it("applies to the 'always' keys while the 'when' selector doesn't match", () => {
        attachKeyGuard(root, ["ArrowDown", "Home"], "[aria-expanded='true']", ["ArrowDown"]);

        expect(press(button, "ArrowDown").defaultPrevented).toBe(true);
        expect(press(button, "Home").defaultPrevented).toBe(false);
    });

    it("stops guarding after detach", () => {
        attachKeyGuard(root, ["ArrowDown"], null);
        detachKeyGuard(root);
        expect(press(button, "ArrowDown").defaultPrevented).toBe(false);
    });
});
