import { beforeEach, describe, expect, it } from "vitest";
import "../chart";
import { setBox } from "./geometry";

const LINE = "line\t0px\nMon\t1 GB\t80%\t–\t\nTue\t2 GB\t60%\t5 GB\t10%\nWed\t3 GB\t40%\t6 GB\t5%";

describe("chart", () => {
    let plot: HTMLElement;
    const get = (name: string): HTMLElement => plot.querySelector<HTMLElement>(`[data-wax-chart-${name}]`)!;
    const texts = (name: string): (string | null)[] =>
        Array.from(plot.querySelectorAll(`[data-wax-chart-${name}]`), (e) => e.textContent);

    function render(points: string): void {
        document.body.innerHTML = `
            <div tabindex="0"><i data-wax-chart-mark hidden></i>
                <i data-wax-chart-dot hidden></i><i data-wax-chart-dot hidden></i>
                <div data-wax-chart-tooltip hidden><p data-wax-chart-label></p>
                    <b data-wax-chart-value></b><b data-wax-chart-name>Down</b>
                    <b data-wax-chart-value></b><b data-wax-chart-name>Up</b></div>
                <p data-wax-chart-live></p></div>`;
        plot = document.body.firstElementChild as HTMLElement;
        plot.dataset.waxChart = points;
        setBox(plot, { left: 100, top: 0, width: 200, height: 100 });
    }

    function pointer(type: string, clientX: number, pointerType = "mouse"): void {
        plot.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType }));
        plot.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX, pointerType }));
    }

    function press(key: string): void {
        plot.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
        plot.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
    }

    beforeEach(() => render(LINE));

    it("shows the point nearest to the pointer and hides when it leaves", () => {
        pointer("pointermove", 190);
        expect(get("tooltip").hidden).toBe(false);
        expect(get("label").textContent).toBe("Tue");
        expect(texts("value")).toEqual(["2 GB", "5 GB"]);
        expect(get("mark").style.left).toBe("50%");
        expect(get("dot").style.top).toBe("60%");
        expect(get("live").textContent).toBe("");

        pointer("pointerleave", 0);
        expect(get("tooltip").hidden).toBe(true);
        expect(get("mark").hidden).toBe(true);
    });

    it("has no dot for a missing value", () => {
        pointer("pointermove", 100);
        expect(Array.from(plot.querySelectorAll<HTMLElement>("[data-wax-chart-dot]"), (d) => d.hidden)).toEqual([false, true]);
        expect(texts("value")).toEqual(["1 GB", "–"]);
    });

    it("finds the bar whose column the pointer is in", () => {
        render("bar\tmin(20%, 16px)\nA\t1\t\t2\t\nB\t3\t\t4\t");
        pointer("pointermove", 199);
        expect(get("label").textContent).toBe("A");
        pointer("pointermove", 201);
        expect(get("label").textContent).toBe("B");
    });

    it("reads points with the arrow keys and announces them", () => {
        press("ArrowRight");
        expect(get("live").textContent).toBe("Mon: Down 1 GB, Up –");
        press("ArrowRight");
        press("ArrowRight");
        press("ArrowRight");
        expect(get("label").textContent).toBe("Wed");
        press("Escape");
        expect(get("tooltip").hidden).toBe(true);
        expect(get("live").textContent).toBe("");
        press("ArrowLeft");
        expect(get("label").textContent).toBe("Wed");
    });

    it("shows a tapped point but ignores touch moves", () => {
        pointer("pointermove", 200, "touch");
        expect(get("tooltip").hidden).toBe(true);
        pointer("pointerup", 200, "touch");
        expect(get("label").textContent).toBe("Tue");
    });

    it("follows new data while a point is shown", async () => {
        press("ArrowRight");
        plot.dataset.waxChart = LINE.replace("1 GB", "9 GB");
        await Promise.resolve();
        expect(texts("value")[0]).toBe("9 GB");

        plot.dataset.waxChart = "line\t0px";
        await Promise.resolve();
        expect(get("tooltip").hidden).toBe(true);
    });
});
