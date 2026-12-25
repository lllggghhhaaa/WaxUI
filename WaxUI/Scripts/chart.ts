/* WaxChart hover, keyboard and touch support, loaded through WaxModulePaths.Chart.
 *
 * The chart renders one hidden tooltip and one set of markers, and describes its points in
 * the plot's data-wax-chart attribute (see DescribePoints in WaxChart.razor for the format).
 * This script moves the markers to the point being read and fills in the texts, which Blazor
 * renders empty and never touches again. Plots are found by that attribute when the pointer
 * or the focus first reaches them, so a chart needs no call of its own.
 */

import { ancestors, on } from "./shared/dom";

interface ChartPoint {
    label: string;
    /** Text and position from the top (empty for bars and gaps), by series. */
    values: { text: string; top: string }[];
}

interface ChartData {
    source: string;
    bars: boolean;
    clear: string;
    points: ChartPoint[];
}

interface PlotState {
    data: ChartData;
    /** The point picked with the keyboard or a tap; it stays until dismissed. */
    active: number | null;
    shown: number | null;
    /** Follows new data while a point is shown. */
    observer: MutationObserver;
}

const PLOT = "[data-wax-chart]";

const plots = new WeakMap<HTMLElement, PlotState>();

function parse(source: string): ChartData {
    const [head, ...lines] = source.split("\n");
    const [kind, clear] = head.split("\t");
    const points = lines.map((line) => {
        const [label, ...fields] = line.split("\t");
        const values: ChartPoint["values"] = [];
        for (let i = 0; i + 1 < fields.length; i += 2) values.push({ text: fields[i], top: fields[i + 1] });
        return { label, values };
    });

    return { source, bars: kind === "bar", clear, points };
}

/** The plot's points, parsed again only after Blazor rendered different ones. */
function read(plot: HTMLElement, state: PlotState): ChartData {
    const source = plot.dataset.waxChart ?? "";
    if (source !== state.data.source) state.data = parse(source);
    return state.data;
}

function find(plot: HTMLElement, name: string): HTMLElement | null {
    return plot.querySelector<HTMLElement>(`[data-wax-chart-${name}]`);
}

function findAll(plot: HTMLElement, name: string): HTMLElement[] {
    return Array.from(plot.querySelectorAll<HTMLElement>(`[data-wax-chart-${name}]`));
}

function setText(element: Element | null | undefined, text: string): void {
    if (element && element.textContent !== text) element.textContent = text;
}

function hide(plot: HTMLElement, state: PlotState): void {
    state.shown = null;
    state.observer.disconnect();
    for (const element of [find(plot, "mark"), find(plot, "tooltip"), ...findAll(plot, "dot")]) {
        if (element) element.hidden = true;
    }
}

function show(plot: HTMLElement, state: PlotState, index: number): void {
    const { bars, clear, points } = read(plot, state);
    const point = points[index];
    const mark = find(plot, "mark");
    const tooltip = find(plot, "tooltip");
    if (!point || !mark || !tooltip) {
        hide(plot, state);
        return;
    }

    const count = points.length;
    const x = bars ? (index + 0.5) * 100 / count : count <= 1 ? 50 : index * 100 / (count - 1);

    if (bars) {
        mark.style.left = `calc(${index * 100 / count}% + 4px)`;
        mark.style.width = `calc(${100 / count}% - 8px)`;
    } else {
        mark.style.left = `${x}%`;
    }
    mark.hidden = false;

    for (const [series, dot] of findAll(plot, "dot").entries()) {
        const top = point.values[series]?.top ?? "";
        dot.style.left = `${x}%`;
        dot.style.top = top;
        dot.hidden = top === "";
    }

    setText(find(plot, "label"), point.label);
    for (const [series, value] of findAll(plot, "value").entries()) setText(value, point.values[series]?.text ?? "");

    // On the side with more room.
    const before = index * 2 < count;
    tooltip.style.left = before ? `calc(${x}% + ${clear} + 10px)` : "";
    tooltip.style.right = before ? "" : `calc(${100 - x}% + ${clear} + 10px)`;
    tooltip.hidden = false;

    if (state.shown === null) state.observer.observe(plot, { attributeFilter: ["data-wax-chart"] });
    state.shown = index;
}

/** Shows a point until it is dismissed and has screen readers announce it; null dismisses it. */
function activate(plot: HTMLElement, state: PlotState, index: number | null): void {
    state.active = index;
    const point = index === null ? undefined : read(plot, state).points[index];
    if (index === null || !point) hide(plot, state);
    else show(plot, state, index);

    const names = findAll(plot, "name");
    setText(find(plot, "live"), point
        ? `${point.label}: ${point.values.map((v, s) => `${names[s]?.textContent ?? ""} ${v.text}`).join(", ")}`
        : "");
}

function indexAt(plot: HTMLElement, state: PlotState, clientX: number): number {
    const { bars, points } = read(plot, state);
    const rect = plot.getBoundingClientRect();
    const position = rect.width > 0 ? (clientX - rect.left) / rect.width : 0;
    const index = bars ? Math.floor(position * points.length) : Math.round(position * (points.length - 1));
    return Math.min(points.length - 1, Math.max(0, index));
}

function onKeyDown(plot: HTMLElement, state: PlotState, e: KeyboardEvent): void {
    const last = read(plot, state).points.length - 1;
    const { active } = state;
    if (e.key === "ArrowRight") activate(plot, state, active === null ? 0 : Math.min(last, active + 1));
    else if (e.key === "ArrowLeft") activate(plot, state, active === null ? last : Math.max(0, active - 1));
    else if (e.key === "Escape") activate(plot, state, null);
}

function attach(plot: HTMLElement): void {
    if (plots.has(plot)) return;

    const state: PlotState = {
        data: parse(plot.dataset.waxChart ?? ""),
        active: null,
        shown: null,
        observer: new MutationObserver(() => {
            if (state.active !== null) activate(plot, state, state.active);
            else if (state.shown !== null) show(plot, state, state.shown);
        }),
    };
    plots.set(plot, state);

    // The listeners go away with the plot.
    const removers: (() => void)[] = [];
    on<PointerEvent>(plot, "pointermove", (e) => {
        if (e.pointerType === "touch") return;
        const index = indexAt(plot, state, e.clientX);
        if (index !== state.shown) show(plot, state, index);
    }, removers);
    on(plot, "pointerleave", () => {
        if (state.active === null) hide(plot, state);
        else show(plot, state, state.active);
    }, removers);
    on<PointerEvent>(plot, "pointerdown", (e) => {
        activate(plot, state, null);
        if (e.pointerType !== "touch") show(plot, state, indexAt(plot, state, e.clientX));
    }, removers);
    // Touch has no hover. Scrolling ends in pointercancel instead, so it doesn't count as a tap.
    on<PointerEvent>(plot, "pointerup", (e) => {
        if (e.pointerType === "touch") activate(plot, state, indexAt(plot, state, e.clientX));
    }, removers);
    on(plot, "blur", () => activate(plot, state, null), removers);
    on<KeyboardEvent>(plot, "keydown", (e) => onKeyDown(plot, state, e), removers);
}

for (const type of ["pointerover", "focusin"]) {
    document.addEventListener(type, (e) => {
        for (const plot of ancestors(e.target, PLOT)) attach(plot);
    }, true);
}
