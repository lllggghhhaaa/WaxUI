import { afterEach, describe, expect, it, type Mock, vi } from "vitest";
import { hide, show } from "../dialog";
import type { DotNetCallback } from "../shared/dom";

function open(): { dialog: HTMLDialogElement; invoke: Mock<DotNetCallback["invokeMethodAsync"]> } {
    const dialog = document.createElement("dialog");
    document.body.append(dialog);
    const invoke = vi.fn<DotNetCallback["invokeMethodAsync"]>(() => Promise.resolve(null));
    show(dialog, { invokeMethodAsync: invoke }, { modal: true, closeOnBackdrop: true });
    return { dialog, invoke };
}

describe("dialog", () => {
    afterEach(() => {
        vi.useRealTimers();
        document.body.replaceChildren();
    });

    it("tells its component if something else closed it", () => {
        const { dialog, invoke } = open();
        dialog.close();
        expect(invoke).toHaveBeenCalledExactlyOnceWith("OnWaxDialogClosed");
    });

    it("stays open if it is reopened before the close event of the last time arrives", () => {
        vi.useFakeTimers();
        const { dialog, invoke } = open();
        hide(dialog);
        vi.advanceTimersByTime(500);
        expect(dialog.open).toBe(false);
        show(dialog, { invokeMethodAsync: invoke }, { modal: true, closeOnBackdrop: true });
        dialog.dispatchEvent(new Event("close")); // Browsers send it with the next frame.
        expect(dialog.open).toBe(true);
        expect(invoke).not.toHaveBeenCalled();
        expect(document.documentElement.style.overflow).toBe("hidden");
        dialog.close();
        expect(invoke).toHaveBeenCalledExactlyOnceWith("OnWaxDialogClosed");
        expect(document.documentElement.style.overflow).toBe("");
    });

    it("calls nobody if it was removed while closing, but lets the page scroll again", () => {
        vi.useFakeTimers();
        const { dialog, invoke } = open();
        expect(document.documentElement.style.overflow).toBe("hidden");
        hide(dialog);
        dialog.remove();
        vi.advanceTimersByTime(500);
        expect(invoke).not.toHaveBeenCalled();
        expect(document.documentElement.style.overflow).toBe("");
    });
});
