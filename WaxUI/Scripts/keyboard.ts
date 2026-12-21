/* Per-key default-action guard.
 *
 * Blazor's @onkeydown:preventDefault is all-or-nothing: it can't prevent the browser
 * default of the keys a component handles (arrows scrolling the page, Space scrolling
 * or re-clicking, Escape cancelling an enclosing <dialog>) while leaving Tab and every
 * other key alone. attachKeyGuard does that for a subtree; the component still handles
 * the key itself through @onkeydown (this listener never stops propagation).
 *
 * `when` optionally restricts the guard to while a selector matches inside the root
 * (or the root itself), e.g. "[aria-expanded='true']" for open dropdowns.
 */

interface Guard {
    listener: (e: KeyboardEvent) => void;
}

const guards = new WeakMap<HTMLElement, Guard>();

export function attachKeyGuard(root: HTMLElement | null, keys: string[], when: string | null): void {
    if (!root) return;
    detachKeyGuard(root);

    const handled = new Set(keys);
    const listener = (e: KeyboardEvent): void => {
        if (!handled.has(e.key) || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
        if (when && !root.matches(when) && !root.querySelector(when)) return;

        e.preventDefault();
    };

    root.addEventListener("keydown", listener);
    guards.set(root, { listener });
}

export function detachKeyGuard(root: HTMLElement | null): void {
    if (!root) return;

    const guard = guards.get(root);
    if (!guard) return;

    root.removeEventListener("keydown", guard.listener);
    guards.delete(root);
}
