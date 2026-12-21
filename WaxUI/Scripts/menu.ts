/* Context menu behaviour for WaxMenu.
 *
 * - place(): keeps the fixed panel inside the viewport. Like native context menus it
 *   opens leftward/upward from the pointer when there's no room, then clamps.
 * - attach(): places the panel, moves focus to the first enabled item, handles
 *   ArrowUp/ArrowDown/Home/End focus movement locally (no circuit round trip) and
 *   prevents Escape's default so an enclosing <dialog> isn't cancelled with the menu.
 * - detach(): restores focus to where it was before the menu opened.
 *
 * Closing on Escape/Tab is handled by the component's own @onkeydown.
 */

interface MenuState {
    previousFocus: Element | null;
    onKeyDown: (e: KeyboardEvent) => void;
}

const MARGIN = 8;
const menus = new WeakMap<HTMLElement, MenuState>();

function enabledItems(panel: HTMLElement): HTMLElement[] {
    return [...panel.querySelectorAll<HTMLElement>("[role='menuitem']:not(:disabled)")];
}

export function place(panel: HTMLElement | null, x: number, y: number): void {
    if (!panel) return;

    // offset* ignore the entrance animation's scale, unlike getBoundingClientRect().
    const width = panel.offsetWidth;
    const height = panel.offsetHeight;
    const viewportWidth = document.documentElement.clientWidth;
    const viewportHeight = document.documentElement.clientHeight;

    let left = x;
    if (left + width > viewportWidth - MARGIN) left = x - width;
    left = Math.min(Math.max(MARGIN, left), Math.max(MARGIN, viewportWidth - MARGIN - width));

    let top = y;
    if (top + height > viewportHeight - MARGIN) top = y - height;
    top = Math.min(Math.max(MARGIN, top), Math.max(MARGIN, viewportHeight - MARGIN - height));

    panel.style.left = `${Math.round(left)}px`;
    panel.style.top = `${Math.round(top)}px`;
}

export function attach(panel: HTMLElement | null, x: number, y: number): void {
    if (!panel || menus.has(panel)) return;

    place(panel, x, y);

    const onKeyDown = (e: KeyboardEvent): void => {
        if (e.key === "Escape") {
            e.preventDefault();
            return;
        }

        // Arrow keys inside the slider row adjust the slider.
        if (e.target instanceof HTMLInputElement) return;

        const items = enabledItems(panel);
        if (items.length === 0) return;

        const active = document.activeElement;
        const current = active instanceof HTMLElement ? items.indexOf(active) : -1;
        let next: number;
        switch (e.key) {
            case "ArrowDown":
                next = current < 0 ? 0 : (current + 1) % items.length;
                break;
            case "ArrowUp":
                next = current < 0 ? items.length - 1 : (current - 1 + items.length) % items.length;
                break;
            case "Home":
                next = 0;
                break;
            case "End":
                next = items.length - 1;
                break;
            default:
                return;
        }

        e.preventDefault();
        items[next].focus();
    };

    panel.addEventListener("keydown", onKeyDown);
    menus.set(panel, { previousFocus: document.activeElement, onKeyDown });

    const first = enabledItems(panel)[0];
    (first ?? panel).focus({ preventScroll: true });
}

export function detach(panel: HTMLElement | null): void {
    if (!panel) return;

    const state = menus.get(panel);
    if (!state) return;

    menus.delete(panel);
    panel.removeEventListener("keydown", state.onKeyDown);

    // Give focus back only if it's still in the menu (or was dropped to <body>), so a
    // click that moved focus elsewhere isn't overridden.
    const active = document.activeElement;
    const focusLost = !active || active === document.body || panel.contains(active);
    if (focusLost && state.previousFocus instanceof HTMLElement && state.previousFocus.isConnected) {
        state.previousFocus.focus({ preventScroll: true });
    }
}
