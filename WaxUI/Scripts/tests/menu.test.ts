import { beforeEach, describe, expect, it } from "vitest";
import { place } from "../menu";
import { setBox, setViewport } from "./geometry";

describe("menu place()", () => {
    let panel: HTMLElement;

    beforeEach(() => {
        document.body.innerHTML = "";
        setViewport(1024, 768);
        panel = document.createElement("div");
        document.body.append(panel);
        setBox(panel, { left: 0, top: 0, width: 224, height: 200 });
    });

    it("opens at the pointer when it fits", () => {
        place(panel, 300, 200);
        expect([panel.style.left, panel.style.top]).toEqual(["300px", "200px"]);
    });

    it("opens leftward and upward near the bottom-right corner", () => {
        place(panel, 1000, 740);
        expect([panel.style.left, panel.style.top]).toEqual([`${1000 - 224}px`, `${740 - 200}px`]);
    });

    it("clamps into the viewport margin when neither direction fits", () => {
        setBox(panel, { left: 0, top: 0, width: 224, height: 900 });
        place(panel, 20, 400);
        expect(panel.style.top).toBe("8px");
    });
});
