/* Wax theme module.
 *
 * Theme model: "light", "dark" or "system". The C# ThemeService (Services/Theme)
 * stores the user *preference*; this module resolves it against the OS preference
 * and applies the resulting class so Tailwind's `dark:` variant (which matches
 * `html.theme-dark`, see Theme/tokens.css) behaves identically in explicit-dark
 * and system modes.
 *
 * The resolved scheme is also mirrored into a cookie that the root component
 * (App.razor) SSRs onto `<html>`. Blazor's enhanced navigation patches the
 * <html> class attribute from the SSR response; without a server-rendered
 * class that patch wipes the applied class off and the page flashes with the
 * wrong theme for a few frames until interop re-applies it.
 *
 * Constants are shared with the inline <head> preloader through shared/theme.ts.
 */

import { type ResolvedTheme, STORAGE_KEY, THEME_PREFIX, writeThemeCookie } from "./shared/theme";

const media = window.matchMedia("(prefers-color-scheme: dark)");
const root = document.documentElement;

function removeThemeClasses(): void {
    [...root.classList]
        .filter(c => c.startsWith(THEME_PREFIX))
        .forEach(c => root.classList.remove(c));
}

function resolveTheme(theme: string | null): ResolvedTheme {
    if (!theme || theme.toLowerCase() === "system")
        return media.matches ? "dark" : "light";

    return theme.toLowerCase() === "dark" ? "dark" : "light";
}

function applyClasses(resolved: ResolvedTheme): void {
    removeThemeClasses();

    root.classList.add(`${THEME_PREFIX}${resolved}`);

    // Keep the SSR cookie in step with the applied class so enhanced navigation
    // renders the same attribute it would patch (no-op) instead of wiping it.
    writeThemeCookie(resolved);
}

// localStorage throws in storage-restricted contexts (sandboxed iframes, some privacy
// modes); the theme then simply isn't persisted across loads.
function readStored(): string | null {
    try {
        return localStorage.getItem(STORAGE_KEY);
    } catch {
        return null;
    }
}

export function getTheme(): string | null {
    return readStored();
}

export function setTheme(theme: string): void {
    try {
        localStorage.setItem(STORAGE_KEY, theme);
    } catch {
        // Not persisted; still applied for this page.
    }
    applyClasses(resolveTheme(theme));
}

export function getSystemTheme(): ResolvedTheme {
    return media.matches ? "dark" : "light";
}

export function applyTheme(theme: string): void {
    applyClasses(resolveTheme(theme));
}

media.addEventListener("change", () => {
    applyClasses(resolveTheme(readStored()));
});
