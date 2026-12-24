import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { anchorDropdown, createsFixedContainingBlock, releaseDropdown, revealOption } from "../popover";
import { setBox, setViewport } from "./geometry";

const options = { placement: "bottom-start", offset: 8, matchWidth: true, fitHeight: false };

/** A computed style with only the given properties set (others read as undefined). */
const style = (props: Record<string, string>) => props as unknown as CSSStyleDeclaration;

describe("anchorDropdown()", () => {
    let trigger: HTMLElement;
    let panel: HTMLElement;

    beforeEach(() => {
        document.body.innerHTML = "";
        setViewport(1024, 768);
        trigger = document.createElement("button");
        panel = document.createElement("div");
        panel.style.visibility = "hidden";
        document.body.append(trigger, panel);
        setBox(panel, { left: 0, top: 0, width: 200, height: 150 });
    });

    afterEach(() => releaseDropdown("test"));

    it("places the panel below the trigger, matches its width and reveals it", () => {
        setBox(trigger, { left: 100, top: 100, width: 240, height: 40 });

        const applied = anchorDropdown("test", trigger, panel, null, options);

        expect(applied).toBe("bottom-start");
        expect(panel.style.left).toBe("100px");
        expect(panel.style.top).toBe(`${140 + 8}px`);
        expect(panel.style.width).toBe("240px");
        expect(panel.style.visibility).toBe("");
    });

    it("flips above the trigger when there is no room below", () => {
        setBox(trigger, { left: 100, top: 700, width: 240, height: 40 });

        const applied = anchorDropdown("test", trigger, panel, null, options);

        expect(applied).toBe("top-start");
        expect(panel.style.top).toBe(`${700 - 8 - 150}px`);
    });

    it("aligns to the trigger's end for bottom-end", () => {
        setBox(trigger, { left: 600, top: 100, width: 240, height: 40 });

        anchorDropdown("test", trigger, panel, null, { ...options, placement: "bottom-end", matchWidth: false });

        expect(panel.style.left).toBe(`${840 - 200}px`);
    });

    it("offsets by a transformed ancestor, which is the fixed containing block (e.g. WaxDialog)", () => {
        const dialog = document.createElement("div");
        dialog.style.transform = "translate(-50%, -50%)";
        document.body.append(dialog);
        dialog.append(trigger, panel);
        setBox(dialog, { left: 300, top: 200, width: 440, height: 400 });
        setBox(trigger, { left: 320, top: 260, width: 400, height: 40 });

        anchorDropdown("test", trigger, panel, null, options);

        // Viewport position (320, 308) minus the dialog's origin (300, 200).
        expect([panel.style.left, panel.style.top]).toEqual(["20px", "108px"]);
    });

    it("stretches the backdrop over the viewport inside a containing block", () => {
        const dialog = document.createElement("div");
        dialog.style.transform = "translateX(-50%)";
        const backdrop = document.createElement("div");
        document.body.append(dialog);
        dialog.append(trigger, backdrop, panel);
        setBox(dialog, { left: 300, top: 200, width: 440, height: 400 });
        setBox(trigger, { left: 320, top: 260, width: 400, height: 40 });

        anchorDropdown("test", trigger, panel, backdrop, options);

        expect([backdrop.style.left, backdrop.style.top]).toEqual(["-300px", "-200px"]);
        expect([backdrop.style.width, backdrop.style.height]).toEqual(["1024px", "768px"]);
    });

    it("shrinks a scrollable panel to the larger free side when it fits neither", () => {
        setBox(trigger, { left: 100, top: 300, width: 240, height: 40 });
        setBox(panel, { left: 0, top: 0, width: 200, height: 1000 });

        anchorDropdown("test", trigger, panel, null, { ...options, fitHeight: true });

        // Below: 768 - 340 - 8 - 8 = 412; above: 300 - 8 - 8 = 284.
        expect(panel.style.maxHeight).toBe("412px");
    });
});

/** A 100px high list of 40px options, scrolled to the given position. */
function list(scrollTop: number): HTMLElement {
    document.body.innerHTML = "<div>" + [0, 1, 2, 3, 4].map((i) => `<p id="option-${i}"></p>`).join("") + "</div>";
    const panel = document.body.firstElementChild as HTMLElement;
    Object.defineProperty(panel, "clientHeight", { value: 100 });
    [...panel.children].forEach((option, i) => {
        Object.defineProperty(option, "offsetTop", { value: 8 + i * 40 });
        Object.defineProperty(option, "offsetHeight", { value: 40 });
    });
    panel.scrollTop = scrollTop;
    return panel;
}

describe("revealOption()", () => {
    it.each([
        ["down to an option below", 0, 4, 116],
        ["up to an option above", 116, 0, 0],
        ["not at all for a visible option", 40, 2, 40],
    ])("scrolls %s", (_, from, option, expected) => {
        const panel = list(from);

        revealOption(panel, `option-${option}`);

        expect(panel.scrollTop).toBe(expected);
    });
});

describe("createsFixedContainingBlock()", () => {
    it("treats initial and empty values as no containing block", () => {
        expect(createsFixedContainingBlock(style({ transform: "none", filter: "", willChange: "auto", contain: "none" }))).toBe(false);
    });

    it.each([
        ["transform", { transform: "matrix(1, 0, 0, 1, 0, 0)" }],
        ["translate", { translate: "-50% -50%" }],
        ["filter", { filter: "blur(2px)" }],
        ["will-change", { willChange: "transform" }],
        ["contain", { contain: "paint" }],
        ["container-type", { containerType: "inline-size" }],
    ])("detects %s", (_, props) => {
        expect(createsFixedContainingBlock(style(props))).toBe(true);
    });
});
