/* WaxTooltip browser support, loaded through WaxModulePaths.Tooltip.
 *
 * Showing and hiding happens entirely here, so hovering never costs a .NET round trip.
 * The panel is toggled through its `hidden` attribute, which Blazor renders once and
 * never touches again. Behaviour follows WCAG 1.4.13: the tooltip also opens on keyboard
 * focus, stays open while the pointer is over it, and closes on Escape.
 *
 * Triggers carry data-wax-tooltip="<placement> <offset> <delay>" (left out while the tooltip
 * is disabled) and are followed by their panel. One set of document listeners and one
 * observer serve them all, so a page full of tooltips makes no calls of its own.
 */

import { ancestors, on } from "./shared/dom";
import { position } from "./popover";

interface TooltipState {
    timer: number;
    openRemovers: (() => void)[];
    described: { element: Element; id: string } | null;
}

const HIDE_DELAY = 100;
const TRIGGER = "[data-wax-tooltip]";
const PANEL = `${TRIGGER} + [role='tooltip']`;
const FOCUSABLE = "a[href], button, input, select, textarea, [tabindex]";

const states = new WeakMap<HTMLElement, TooltipState>();
const open = new Set<HTMLElement>();

function stateOf(trigger: HTMLElement): TooltipState {
    let state = states.get(trigger);
    if (!state) states.set(trigger, state = { timer: 0, openRemovers: [], described: null });
    return state;
}

function panelOf(trigger: HTMLElement): HTMLElement | null {
    const panel = trigger.nextElementSibling;
    return panel instanceof HTMLElement ? panel : null;
}

function hide(trigger: HTMLElement): void {
    const state = stateOf(trigger);
    clearTimeout(state.timer);
    for (const remove of state.openRemovers) remove();
    state.openRemovers = [];
    open.delete(trigger);

    const panel = panelOf(trigger);
    if (panel) panel.hidden = true;
}

function show(trigger: HTMLElement): void {
    const state = stateOf(trigger);
    clearTimeout(state.timer);
    const panel = panelOf(trigger);
    const options = trigger.dataset.waxTooltip;
    if (!trigger.isConnected || options === undefined || !panel?.hidden) return;

    const [placement, offset] = options.split(" ");
    panel.hidden = false;
    position(trigger, panel, null, placement, Number(offset));
    open.add(trigger);

    on<KeyboardEvent>(document, "keydown", (e) => {
        if (e.key !== "Escape") return;
        // Closes only the tooltip, not the dialog or popover around it.
        e.preventDefault();
        e.stopPropagation();
        hide(trigger);
    }, state.openRemovers, true);
    on(window, "scroll", () => hide(trigger), state.openRemovers, true);
}

function showSoon(trigger: HTMLElement): void {
    const state = stateOf(trigger);
    clearTimeout(state.timer);
    const delay = Number(trigger.dataset.waxTooltip?.split(" ")[2]);
    state.timer = window.setTimeout(() => show(trigger), delay);
}

function hideSoon(trigger: HTMLElement): void {
    const state = stateOf(trigger);
    clearTimeout(state.timer);
    state.timer = window.setTimeout(() => hide(trigger), HIDE_DELAY);
}

/** Links the tooltip to the element that takes focus, where screen readers announce it. */
function describe(trigger: HTMLElement): void {
    const state = stateOf(trigger);
    const panel = panelOf(trigger);
    const enabled = panel !== null && trigger.hasAttribute("data-wax-tooltip");
    const target = enabled ? trigger.querySelector(FOCUSABLE) ?? trigger.firstElementChild : null;
    if (target === (state.described?.element ?? null)) return;

    if (state.described?.element.getAttribute("aria-describedby") === state.described?.id) {
        state.described?.element.removeAttribute("aria-describedby");
    }

    // An existing description (e.g. a field's helper text) belongs to the content; keep it.
    if (target && panel && !target.hasAttribute("aria-describedby")) target.setAttribute("aria-describedby", panel.id);
    state.described = target && panel ? { element: target, id: panel.id } : null;
}

/** The elements the pointer moved into or out of; moves between their children don't count. */
function* crossed(e: PointerEvent, selector: string): Generator<HTMLElement> {
    for (const element of ancestors(e.target, selector)) {
        if (!(e.relatedTarget instanceof Node && element.contains(e.relatedTarget))) yield element;
    }
}

function triggerOf(panel: HTMLElement): HTMLElement {
    return panel.previousElementSibling as HTMLElement;
}

document.addEventListener("pointerover", (e) => {
    // A tap would leave the tooltip stuck open: touch has no pointer to move away.
    if (e.pointerType !== "touch") {
        for (const trigger of crossed(e, TRIGGER)) showSoon(trigger);
    }
    for (const panel of crossed(e, PANEL)) clearTimeout(stateOf(triggerOf(panel)).timer);
}, true);

document.addEventListener("pointerout", (e) => {
    for (const trigger of crossed(e, TRIGGER)) hideSoon(trigger);
    for (const panel of crossed(e, PANEL)) hideSoon(triggerOf(panel));
}, true);

document.addEventListener("pointerdown", (e) => {
    for (const trigger of ancestors(e.target, TRIGGER)) hide(trigger);
}, true);

document.addEventListener("focusin", (e) => {
    if (!(e.target instanceof Element && e.target.matches(":focus-visible"))) return;
    for (const trigger of ancestors(e.target, TRIGGER)) show(trigger);
}, true);

document.addEventListener("focusout", (e) => {
    for (const trigger of ancestors(e.target, TRIGGER)) hide(trigger);
}, true);

// Renders add and remove tooltips, and may replace the element inside one that takes focus or
// change whether it does.
new MutationObserver((records) => {
    const changed = new Set<HTMLElement>();
    for (const { type, attributeName, target, addedNodes } of records) {
        if (type === "attributes" && attributeName === "data-wax-tooltip") changed.add(target as HTMLElement);
        for (const trigger of ancestors(target, TRIGGER)) changed.add(trigger);
        for (const node of addedNodes) {
            if (!(node instanceof HTMLElement)) continue;
            if (node.matches(TRIGGER)) changed.add(node);
            for (const trigger of node.querySelectorAll<HTMLElement>(TRIGGER)) changed.add(trigger);
        }
    }

    for (const trigger of changed) describe(trigger);
    for (const trigger of open) {
        if (!trigger.isConnected || !trigger.hasAttribute("data-wax-tooltip")) hide(trigger);
    }
}).observe(document, { childList: true, subtree: true, attributeFilter: ["data-wax-tooltip", "href", "tabindex"] });

for (const trigger of document.querySelectorAll<HTMLElement>(TRIGGER)) describe(trigger);
