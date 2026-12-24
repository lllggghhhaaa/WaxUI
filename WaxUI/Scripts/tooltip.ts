/* WaxTooltip browser support, loaded through WaxModulePaths.Tooltip.
 *
 * Showing and hiding happens entirely here, so hovering never costs a .NET round trip.
 * The panel is toggled through its `hidden` attribute, which Blazor renders once and
 * never touches again. Behaviour follows WCAG 1.4.13: the tooltip also opens on keyboard
 * focus, stays open while the pointer is over it, and closes on Escape.
 */

import { on } from "./shared/dom";
import { position } from "./popover";

export interface WaxTooltipOptions {
    placement: string;
    offset: number;
    delay: number;
    disabled: boolean;
}

interface TooltipState {
    opts: WaxTooltipOptions;
    timer: number;
    removers: (() => void)[];
    openRemovers: (() => void)[];
    described: Element | null;
}

const HIDE_DELAY = 100;
const FOCUSABLE = "a[href], button, input, select, textarea, [tabindex]";

const states = new WeakMap<HTMLElement, TooltipState>();

function hide(panel: HTMLElement, state: TooltipState): void {
    clearTimeout(state.timer);
    panel.hidden = true;
    for (const remove of state.openRemovers) remove();
    state.openRemovers = [];
}

function show(trigger: HTMLElement, panel: HTMLElement, state: TooltipState): void {
    clearTimeout(state.timer);
    if (state.opts.disabled || !panel.hidden) return;

    panel.hidden = false;
    position(trigger, panel, null, state.opts.placement, state.opts.offset);

    on<KeyboardEvent>(document, "keydown", (e) => {
        if (e.key !== "Escape") return;
        // Closes only the tooltip, not the dialog or popover around it.
        e.preventDefault();
        e.stopPropagation();
        hide(panel, state);
    }, state.openRemovers, true);
    on(window, "scroll", () => hide(panel, state), state.openRemovers, true);
}

/** Links the tooltip to the element that takes focus, where screen readers announce it. */
function describe(trigger: HTMLElement, panel: HTMLElement, state: TooltipState): void {
    const target = state.opts.disabled ? null : trigger.querySelector(FOCUSABLE) ?? trigger.firstElementChild;
    if (target === state.described) return;

    if (state.described?.getAttribute("aria-describedby") === panel.id) {
        state.described.removeAttribute("aria-describedby");
    }

    // An existing description (e.g. a field's helper text) belongs to the content; keep it.
    if (target && !target.hasAttribute("aria-describedby")) target.setAttribute("aria-describedby", panel.id);
    state.described = target;
}

/** Idempotent: called after the first render and whenever the options change. */
export function sync(trigger: HTMLElement, panel: HTMLElement, options: WaxTooltipOptions): void {
    let state = states.get(panel);
    if (!state) {
        const created: TooltipState = { opts: options, timer: 0, removers: [], openRemovers: [], described: null };
        state = created;
        states.set(panel, created);

        const showSoon = (): void => {
            clearTimeout(created.timer);
            created.timer = window.setTimeout(() => show(trigger, panel, created), created.opts.delay);
        };
        const hideSoon = (): void => {
            clearTimeout(created.timer);
            created.timer = window.setTimeout(() => hide(panel, created), HIDE_DELAY);
        };

        on<PointerEvent>(trigger, "pointerenter", (e) => {
            // A tap would leave the tooltip stuck open: touch has no pointer to move away.
            if (e.pointerType !== "touch") showSoon();
        }, created.removers);
        on(trigger, "pointerleave", hideSoon, created.removers);
        on(trigger, "pointerdown", () => hide(panel, created), created.removers);
        on(trigger, "focusin", (e) => {
            if (e.target instanceof Element && e.target.matches(":focus-visible")) show(trigger, panel, created);
        }, created.removers);
        on(trigger, "focusout", () => hide(panel, created), created.removers);
        on(panel, "pointerenter", () => clearTimeout(created.timer), created.removers);
        on(panel, "pointerleave", hideSoon, created.removers);

        // A render may replace the element that takes focus, or change whether it does.
        const observer = new MutationObserver(() => describe(trigger, panel, created));
        observer.observe(trigger, { childList: true, subtree: true, attributeFilter: ["href", "tabindex"] });
        created.removers.push(() => observer.disconnect());
    }

    state.opts = options;
    describe(trigger, panel, state);
    if (options.disabled) hide(panel, state);
}

export function detach(panel: HTMLElement): void {
    const state = states.get(panel);
    if (!state) return;

    hide(panel, state);
    for (const remove of state.removers) remove();
    states.delete(panel);
}
