/* Wax theme preloader.
 *
 * Compiled into the ThemePreloaderScript const (see Scripts/build.mjs) and inlined
 * by ThemePreloader.razor so it executes while the <head> parses — before first
 * paint and before any module import — which is what prevents the wrong-theme
 * flash. It is bundled into a self-contained IIFE: imports are inlined by esbuild,
 * but keep them tiny (everything here ships inline in every page) and add no exports.
 */

import { STORAGE_KEY, THEME_MODES, THEME_PREFIX, writeThemeCookie } from "./shared/theme";

const root = document.documentElement;

[...root.classList]
    .filter(c => c.startsWith(THEME_PREFIX))
    .forEach(c => root.classList.remove(c));

// localStorage throws in storage-restricted contexts (sandboxed iframes, some privacy
// modes); fall back to "system" so a theme class is still applied before first paint.
let stored: string | undefined;
try {
    stored = localStorage.getItem(STORAGE_KEY)?.toLowerCase();
} catch {
    stored = undefined;
}
const theme = stored && THEME_MODES.includes(stored) ? stored : "system";

const resolved = theme === "dark"
    ? "dark"
    : theme === "light" || !window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "light"
        : "dark";

root.classList.add(THEME_PREFIX + resolved);

/* Enhanced navigation patches the <html> class attribute from the SSR response.
 * Without this cookie the server response has no class, so it wipes the preloader's
 * class off and paints the wrong theme for a few frames until interop re-applies it.
 * Mirroring the resolved scheme into a cookie lets the root component SSR
 * <html class="theme-…">, making the patch a no-op.
 */
writeThemeCookie(resolved);
