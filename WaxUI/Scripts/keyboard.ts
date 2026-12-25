/* Per-key default-action guard.
 *
 * Blazor's @onkeydown:preventDefault is all-or-nothing: it can't prevent the browser
 * default of the keys a component handles (arrows scrolling the page, Space scrolling
 * or re-clicking, Escape cancelling an enclosing <dialog>) while leaving Tab and every
 * other key alone. An element with data-wax-keys gets that for its subtree; the component
 * still handles the key itself through @onkeydown (nothing here stops propagation).
 *
 *   data-wax-keys         keys to prevent, separated by spaces; the space bar is "Space"
 *   data-wax-keys-when    optional selector that must match the element or a descendant,
 *                         e.g. "[aria-expanded='true']" for open dropdowns
 *   data-wax-keys-always  keys exempt from it, e.g. the arrows that open a closed one
 *
 * One listener serves every element, so components only render the attributes (WaxKeyGuard).
 */

import { ancestors } from "./shared/dom";

function guards(root: HTMLElement, key: string): boolean {
    const { waxKeys = "", waxKeysWhen: when, waxKeysAlways: always = "" } = root.dataset;
    if (always.split(" ").includes(key)) return true;
    if (!waxKeys.split(" ").includes(key)) return false;
    return !when || root.matches(when) || root.querySelector(when) !== null;
}

// Capturing, so that popovers and dialogs, which leave prevented keys alone, see the result.
document.addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;

    const key = e.key === " " ? "Space" : e.key;
    for (const root of ancestors(e.target, "[data-wax-keys]")) {
        if (!guards(root, key)) continue;
        e.preventDefault();
        return;
    }
}, true);
