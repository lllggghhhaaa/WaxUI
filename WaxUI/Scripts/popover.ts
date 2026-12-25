// Browser helpers for WaxPopover: viewport-aware floating positioning (flip + shift),
// trigger interaction listeners, and outside click / Escape / scroll bridging back to
// Blazor. Imported through WaxJsModule (./_content/WaxUI/js/popover.g.js).
//
// `sync` is the entry point the WaxPopover component calls after every render. It
// reconciles listeners against the requested state and, while open, positions the
// panel and returns the placement that ended up applied (which may have flipped);
// Blazor uses that to render the matching arrow. Scroll/resize repositioning happens
// here without a .NET roundtrip; a scroll-driven flip notifies Blazor once.
//
// `attachAnchored` / `detachAnchored` provide the same positioning and dismissal
// behaviour for popovers opened through IWaxPopoverService, whose panel lives in
// WaxPopoverOutlet instead of next to its trigger in the component tree.

import { type DotNetCallback, on, perFrame } from "./shared/dom";

type WaxPopoverCallback = DotNetCallback;

export interface WaxPopoverSyncOptions {
    open: boolean;
    trigger: "click" | "hover" | "focus" | "manual";
    placement: string; // "bottom-start" | "top" | ... (side + optional start/end)
    offset: number;
    arrow: boolean;
    closeOnEscape: boolean;
}

interface PopoverState {
    triggerEl: HTMLElement;
    panel: HTMLElement;
    arrow: HTMLElement | null;
    dotnet: WaxPopoverCallback;
    opts: WaxPopoverSyncOptions;
    boundTrigger: string | null;
    applied: string | null;
    removers: (() => void)[];
    triggerRemovers: (() => void)[];
    closeTimer: number | null;
}

type Side = "top" | "bottom" | "left" | "right";

const states = new WeakMap<HTMLElement, PopoverState>();

const VIEWPORT_MARGIN = 8;
const HOVER_CLOSE_DELAY = 120;
const ARROW = 8; // px square (size-2); rotated 45° it protrudes ARROW/2 past the edge


/* ---- Escape stack ----------------------------------------------------------------
 *
 * One document listener for every open popover: Escape closes only the most recently
 * opened one that allows it, and its default is prevented so an enclosing <dialog>
 * isn't cancelled by the same key press. Keys already handled (defaultPrevented, e.g.
 * by an open WaxSelect or WaxMenu inside the panel) are left alone.
 */

interface EscapeEntry {
    enabled: () => boolean;
    close: () => void;
}

const escapeStack: EscapeEntry[] = [];
let escapeListening = false;

function onEscapeKey(e: KeyboardEvent): void {
    if (e.key !== "Escape" || e.defaultPrevented) return;

    for (let i = escapeStack.length - 1; i >= 0; i--) {
        const entry = escapeStack[i];
        if (!entry.enabled()) continue;

        e.preventDefault();
        entry.close();
        return;
    }
}

function pushEscape(entry: EscapeEntry, removers: (() => void)[]): void {
    escapeStack.push(entry);
    if (!escapeListening) {
        document.addEventListener("keydown", onEscapeKey);
        escapeListening = true;
    }

    removers.push(() => {
        const index = escapeStack.indexOf(entry);
        if (index >= 0) escapeStack.splice(index, 1);
        if (escapeStack.length === 0 && escapeListening) {
            document.removeEventListener("keydown", onEscapeKey);
            escapeListening = false;
        }
    });
}


/* ---- Fixed-position containing block ----------------------------------------------
 *
 * position: fixed is relative to the viewport only while no ancestor establishes a
 * containing block for it (transform/translate/scale/filter/contain/...). WaxDialog
 * centres itself with a translate, so a panel inside a dialog is positioned relative
 * to the dialog instead. Coordinates here are computed in viewport space and shifted
 * by that ancestor's origin.
 */

/** A computed value other than its initial one ("" covers properties a browser doesn't know). */
function isSet(value: string | undefined, initial = "none"): boolean {
    return value !== undefined && value !== "" && value !== initial;
}

export function createsFixedContainingBlock(s: CSSStyleDeclaration): boolean {
    return isSet(s.transform)
        || isSet(s.translate)
        || isSet(s.scale)
        || isSet(s.rotate)
        || isSet(s.perspective)
        || isSet(s.filter)
        || isSet(s.backdropFilter)
        || /transform|perspective|filter|translate|scale|rotate/.test(s.willChange ?? "")
        || /paint|layout|strict|content/.test(s.contain ?? "")
        || isSet(s.containerType, "normal");
}

/** Viewport position of the origin `left/top: 0` maps to for a fixed element. */
function fixedOrigin(el: HTMLElement): { x: number; y: number } {
    for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
        if (createsFixedContainingBlock(getComputedStyle(a))) {
            const r = a.getBoundingClientRect();
            return { x: r.left + a.clientLeft - a.scrollLeft, y: r.top + a.clientTop - a.scrollTop };
        }
    }

    return { x: 0, y: 0 };
}

function clamp(value: number, lo: number, hi: number): number {
    return Math.min(Math.max(value, lo), Math.max(lo, hi));
}

function cancelCloseTimer(state: PopoverState): void {
    if (state.closeTimer !== null) {
        clearTimeout(state.closeTimer);
        state.closeTimer = null;
    }
}

function scheduleClose(state: PopoverState): void {
    if (state.closeTimer !== null) return;
    state.closeTimer = window.setTimeout(() => {
        state.closeTimer = null;
        void state.dotnet.invokeMethodAsync("OnWaxPopoverTriggerLeave");
    }, HOVER_CLOSE_DELAY);
}

function leavesPopover(state: PopoverState, related: EventTarget | null): boolean {
    if (!(related instanceof Node)) return true;
    return !state.panel.contains(related) && !state.triggerEl.contains(related);
}

function bindTrigger(state: PopoverState): void {
    for (const remove of state.triggerRemovers) remove();
    state.triggerRemovers = [];
    const { triggerEl, panel, dotnet } = state;

    switch (state.opts.trigger) {
        case "click":
            on(triggerEl, "click", () => void dotnet.invokeMethodAsync("OnWaxPopoverTriggerActivate"), state.triggerRemovers);
            break;

        case "hover":
            on(triggerEl, "mouseenter", () => {
                cancelCloseTimer(state);
                void dotnet.invokeMethodAsync("OnWaxPopoverTriggerEnter");
            }, state.triggerRemovers);
            on(triggerEl, "mouseleave", () => scheduleClose(state), state.triggerRemovers);
            on(triggerEl, "focusin", () => {
                cancelCloseTimer(state);
                void dotnet.invokeMethodAsync("OnWaxPopoverTriggerFocus");
            }, state.triggerRemovers);
            on(triggerEl, "focusout", (e: FocusEvent) => {
                if (leavesPopover(state, e.relatedTarget)) scheduleClose(state);
            }, state.triggerRemovers);
            on(panel, "mouseenter", () => cancelCloseTimer(state), state.triggerRemovers);
            on(panel, "mouseleave", () => scheduleClose(state), state.triggerRemovers);
            break;

        case "focus":
            on(triggerEl, "focusin", () => void dotnet.invokeMethodAsync("OnWaxPopoverTriggerFocus"), state.triggerRemovers);
            on(triggerEl, "focusout", (e: FocusEvent) => {
                if (leavesPopover(state, e.relatedTarget)) {
                    void dotnet.invokeMethodAsync("OnWaxPopoverTriggerBlur");
                }
            }, state.triggerRemovers);
            break;
    }
}

function bindFloating(state: PopoverState): void {
    if (state.removers.length > 0) return;
    const { panel, triggerEl, dotnet } = state;

    on(document, "pointerdown", (e) => {
        const target = e.target;
        if (target instanceof Node && !panel.contains(target) && !triggerEl.contains(target)) {
            void dotnet.invokeMethodAsync("OnWaxPopoverOutsidePointer");
        }
    }, state.removers);

    pushEscape({
        enabled: () => state.opts.closeOnEscape,
        close: () => void dotnet.invokeMethodAsync("OnWaxPopoverEscape"),
    }, state.removers);

    const reposition = perFrame(() => {
        const applied = applyPosition(state);
        if (applied !== state.applied) {
            state.applied = applied;
            void state.dotnet.invokeMethodAsync("OnWaxPopoverAppliedPlacement", applied);
        }
    }, state.removers);

    // Capture phase: scroll events don't bubble, so this is how nested scroll
    // containers keep the anchored panel glued to its trigger.
    on(window, "scroll", reposition, state.removers, true);
    on(window, "resize", reposition, state.removers);
}

function unbindFloating(state: PopoverState): void {
    cancelCloseTimer(state);
    for (const remove of state.removers) remove();
    state.removers = [];
}

function isSide(value: string | undefined): value is Side {
    return value === "top" || value === "bottom" || value === "left" || value === "right";
}

function fitsOnSide(side: Side, rect: DOMRect, pw: number, ph: number, offset: number): boolean {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const m = VIEWPORT_MARGIN;
    switch (side) {
        case "bottom": return rect.bottom + offset + ph <= vh - m;
        case "top": return rect.top - offset - ph >= m;
        case "right": return rect.right + offset + pw <= vw - m;
        case "left": return rect.left - offset - pw >= m;
    }
}

/** Places a fixed panel next to its anchor (flip, then shift); returns the applied placement. */
export function position(
    anchor: HTMLElement,
    panel: HTMLElement,
    arrow: HTMLElement | null,
    placement: string,
    offset: number,
): string {
    const rect = anchor.getBoundingClientRect();
    const pw = panel.offsetWidth;
    const ph = panel.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const m = VIEWPORT_MARGIN;

    const [sideToken, alignToken] = placement.split("-");
    let side: Side = isSide(sideToken) ? sideToken : "bottom";
    const align = alignToken ?? "center";

    const opposite: Record<Side, Side> = { top: "bottom", bottom: "top", left: "right", right: "left" };
    if (!fitsOnSide(side, rect, pw, ph, offset) && fitsOnSide(opposite[side], rect, pw, ph, offset)) {
        side = opposite[side];
    }

    const mainCoord = (): number => {
        switch (side) {
            case "bottom": return rect.bottom + offset;
            case "top": return rect.top - offset - ph;
            case "right": return rect.right + offset;
            case "left": return rect.left - offset - pw;
        }
    };

    const crossCoord = (): number => {
        if (side === "top" || side === "bottom") {
            if (align === "start") return rect.left;
            if (align === "end") return rect.right - pw;
            return rect.left + rect.width / 2 - pw / 2;
        }
        if (align === "start") return rect.top;
        if (align === "end") return rect.bottom - ph;
        return rect.top + rect.height / 2 - ph / 2;
    };

    let x: number;
    let y: number;
    if (side === "top" || side === "bottom") {
        y = mainCoord();
        x = crossCoord();
        y = clamp(y, m, vh - m - ph);
        x = clamp(x, m, vw - m - pw);
    } else {
        x = mainCoord();
        y = crossCoord();
        x = clamp(x, m, vw - m - pw);
        y = clamp(y, m, vh - m - ph);
    }

    const origin = fixedOrigin(panel);
    panel.style.left = `${Math.round(x - origin.x)}px`;
    panel.style.top = `${Math.round(y - origin.y)}px`;

    if (arrow !== null) {
        if (side === "top" || side === "bottom") {
            const a = clamp(rect.left + rect.width / 2 - x - ARROW / 2, 8, pw - 8 - ARROW);
            arrow.style.left = `${Math.round(a)}px`;
            arrow.style.right = "";
            if (side === "bottom") {
                arrow.style.top = `${-ARROW / 2}px`;
                arrow.style.bottom = "";
            } else {
                arrow.style.bottom = `${-ARROW / 2}px`;
                arrow.style.top = "";
            }
        } else {
            const a = clamp(rect.top + rect.height / 2 - y - ARROW / 2, 8, ph - 8 - ARROW);
            arrow.style.top = `${Math.round(a)}px`;
            arrow.style.bottom = "";
            if (side === "right") {
                arrow.style.left = `${-ARROW / 2}px`;
                arrow.style.right = "";
            } else {
                arrow.style.right = `${-ARROW / 2}px`;
                arrow.style.left = "";
            }
        }
    }

    return align === "center" ? side : `${side}-${align}`;
}

function applyPosition(state: PopoverState): string {
    return position(state.triggerEl, state.panel, state.arrow, state.opts.placement, state.opts.offset);
}

// Reconciles the popover's browser-side state with what Blazor rendered. Idempotent:
/// safe to call after every render. Returns the applied placement while open.
export function sync(
    trigger: HTMLElement,
    panel: HTMLElement,
    arrow: HTMLElement | null,
    dotnet: WaxPopoverCallback,
    options: WaxPopoverSyncOptions,
): string | null {
    let state = states.get(panel);
    if (!state) {
        state = {
            triggerEl: trigger,
            panel,
            arrow,
            dotnet,
            opts: options,
            boundTrigger: null,
            applied: null,
            removers: [],
            triggerRemovers: [],
            closeTimer: null,
        };
        states.set(panel, state);
    }

    state.triggerEl = trigger;
    state.arrow = arrow;
    state.opts = options;

    if (state.boundTrigger !== options.trigger) {
        bindTrigger(state);
        state.boundTrigger = options.trigger;
    }

    if (options.open) {
        bindFloating(state);
        const applied = applyPosition(state);
        state.applied = applied;
        return applied;
    }

    unbindFloating(state);
    state.applied = null;
    return null;
}

/** Sync for closed popovers rendered together, so a list of them costs one call. An element is
 *  null when a later render has already removed it. */
export function syncClosed(popovers: {
    trigger: HTMLElement | null;
    panel: HTMLElement | null;
    arrow: HTMLElement | null;
    dotnet: WaxPopoverCallback;
    options: WaxPopoverSyncOptions;
}[]): void {
    for (const { trigger, panel, arrow, dotnet, options } of popovers) {
        if (trigger && panel) sync(trigger, panel, arrow, dotnet, options);
    }
}

export function detach(panel: HTMLElement): void {
    const state = states.get(panel);
    if (!state) return;
    unbindFloating(state);
    for (const remove of state.triggerRemovers) remove();
    states.delete(panel);
}

/* ---- Service-driven popovers (WaxPopoverOutlet) --------------------------------
 *
 * The outlet renders the panel with position:fixed and hands the anchor element (or
 * a CSS selector) to `attachAnchored`. The same flip/shift math as the declarative
 * component positions it; outside pointer presses and Escape are bridged back to the
 * per-popover Blazor host, which closes its own instance.
 */

export interface WaxAnchoredPopoverOptions {
    placement: string;
    offset: number;
    closeOnOutsideClick: boolean;
    closeOnEscape: boolean;
}

interface AnchoredPopoverState {
    anchor: HTMLElement;
    panel: HTMLElement;
    arrow: HTMLElement | null;
    dotnet: WaxPopoverCallback;
    opts: WaxAnchoredPopoverOptions;
    applied: string | null;
    removers: (() => void)[];
}

const anchoredStates = new WeakMap<HTMLElement, AnchoredPopoverState>();

function applyAnchoredPosition(state: AnchoredPopoverState): string {
    return position(state.anchor, state.panel, state.arrow, state.opts.placement, state.opts.offset);
}

export function attachAnchored(
    anchor: HTMLElement | string,
    panel: HTMLElement,
    arrow: HTMLElement | null,
    dotnet: WaxPopoverCallback,
    options: WaxAnchoredPopoverOptions,
): string | null {
    const anchorEl = typeof anchor === "string"
        ? document.querySelector<HTMLElement>(anchor)
        : anchor;

    if (!anchorEl) {
        return null;
    }

    let state = anchoredStates.get(panel);
    if (!state) {
        const removers: (() => void)[] = [];
        const created: AnchoredPopoverState = {
            anchor: anchorEl,
            panel,
            arrow,
            dotnet,
            opts: options,
            applied: null,
            removers,
        };
        state = created;
        anchoredStates.set(panel, created);

        on(document, "pointerdown", (e) => {
            if (!created.opts.closeOnOutsideClick) return;

            const target = e.target;
            if (target instanceof Node && !panel.contains(target) && !created.anchor.contains(target)) {
                void created.dotnet.invokeMethodAsync("OnWaxPopoverServiceOutside");
            }
        }, removers);

        pushEscape({
            enabled: () => created.opts.closeOnEscape,
            close: () => void created.dotnet.invokeMethodAsync("OnWaxPopoverServiceEscape"),
        }, removers);

        const reposition = perFrame(() => {
            const applied = applyAnchoredPosition(created);
            if (applied !== created.applied) {
                created.applied = applied;
                void created.dotnet.invokeMethodAsync("OnWaxPopoverServicePlacement", applied);
            }
        }, removers);

        // Capture phase: scroll events don't bubble, so nested scroll containers keep
        // the panel glued to its anchor.
        on(window, "scroll", reposition, removers, true);
        on(window, "resize", reposition, removers);
    } else {
        state.anchor = anchorEl;
        state.arrow = arrow;
        state.dotnet = dotnet;
        state.opts = options;
    }

    const applied = applyAnchoredPosition(state);
    state.applied = applied;
    return applied;
}

export function detachAnchored(panel: HTMLElement): void {
    const state = anchoredStates.get(panel);
    if (!state) return;

    for (const remove of state.removers) remove();
    anchoredStates.delete(panel);
}

/* ---- Anchored dropdowns (WaxSelect, WaxDatePicker, WaxColorPicker) ------------------
 *
 * The component renders its panel with position:fixed (hidden via inline
 * visibility:hidden) and its click-away backdrop, then calls anchorDropdown once per
 * open. The panel is placed with the same flip/shift math as popovers, so it escapes
 * overflow-hidden ancestors (dialog cards, scroll areas) and opens upward when there's
 * no room below. It follows scroll, resize and size changes of panel or trigger, and
 * the backdrop is stretched over the viewport even inside a transformed dialog.
 *
 * Keyed by a component id rather than the panel element: by the time Blazor reports
 * the close, the panel is already gone from the DOM and its reference can't resolve.
 */

export interface WaxDropdownOptions {
    placement: string;
    offset: number;
    /** Panel takes the trigger's width (select lists, field-style pickers). */
    matchWidth: boolean;
    /** Scrollable panel that may shrink to the larger free side when it fits neither. */
    fitHeight: boolean;
}

interface DropdownState {
    trigger: HTMLElement;
    panel: HTMLElement;
    backdrop: HTMLElement | null;
    opts: WaxDropdownOptions;
    removers: (() => void)[];
}

const dropdowns = new Map<string, DropdownState>();

function layoutDropdown(state: DropdownState): string {
    const { trigger, panel, backdrop, opts } = state;
    const rect = trigger.getBoundingClientRect();

    if (opts.matchWidth) {
        panel.style.width = `${Math.round(rect.width)}px`;
    }

    if (opts.fitHeight) {
        panel.style.maxHeight = "";
        const below = window.innerHeight - rect.bottom - opts.offset - VIEWPORT_MARGIN;
        const above = rect.top - opts.offset - VIEWPORT_MARGIN;
        if (panel.offsetHeight > below && panel.offsetHeight > above) {
            panel.style.maxHeight = `${Math.max(below, above, 120)}px`;
        }
    }

    const applied = position(trigger, panel, null, opts.placement, opts.offset);

    if (backdrop) {
        const origin = fixedOrigin(backdrop);
        backdrop.style.left = `${-origin.x}px`;
        backdrop.style.top = `${-origin.y}px`;
        backdrop.style.right = "auto";
        backdrop.style.bottom = "auto";
        backdrop.style.width = `${window.innerWidth}px`;
        backdrop.style.height = `${window.innerHeight}px`;
    }

    return applied;
}

export function anchorDropdown(
    key: string,
    trigger: HTMLElement | null,
    panel: HTMLElement | null,
    backdrop: HTMLElement | null,
    options: WaxDropdownOptions,
): string | null {
    releaseDropdown(key);
    if (!trigger || !panel) return null;

    const removers: (() => void)[] = [];
    const state: DropdownState = { trigger, panel, backdrop, opts: options, removers };
    dropdowns.set(key, state);

    const update = perFrame(() => {
        if (!panel.isConnected) {
            releaseDropdown(key);
            return;
        }

        layoutDropdown(state);
    }, removers);

    // Capture phase: scroll events don't bubble, so nested scroll containers are seen too.
    on(window, "scroll", update, removers, true);
    on(window, "resize", update, removers);

    if (typeof ResizeObserver === "function") {
        const observer = new ResizeObserver(update);
        observer.observe(panel);
        observer.observe(trigger);
        removers.push(() => observer.disconnect());
    }

    const applied = layoutDropdown(state);

    // Reveal, and replay the entrance animation that ran while the panel was hidden
    // and unpositioned during the render round trip.
    panel.style.visibility = "";
    for (const animation of panel.getAnimations?.() ?? []) {
        animation.currentTime = 0;
    }

    return applied;
}

/** Scrolls a dropdown's list just enough to show an option. Moves only the list, never the page. */
export function revealOption(panel: HTMLElement | null, optionId: string): void {
    const option = document.getElementById(optionId);
    if (!panel || !option || !panel.contains(option)) return;

    // offset* ignore the entrance animation's scale, unlike getBoundingClientRect().
    const top = option.offsetTop - VIEWPORT_MARGIN;
    const bottom = option.offsetTop + option.offsetHeight + VIEWPORT_MARGIN;
    if (top < panel.scrollTop) panel.scrollTop = top;
    else if (bottom > panel.scrollTop + panel.clientHeight) panel.scrollTop = bottom - panel.clientHeight;
}

export function releaseDropdown(key: string): void {
    const state = dropdowns.get(key);
    if (!state) return;

    dropdowns.delete(key);
    for (const remove of state.removers) remove();
}
