/* Theme constants shared by theme.ts (runtime module) and themePreloader.ts (inline
 * <head> script). THEME_COOKIE must match ThemeCookie.Name in Theme/ThemeCookie.cs,
 * which the root component reads to SSR the <html> class. */

export const STORAGE_KEY = "theme";
export const THEME_PREFIX = "theme-";
export const THEME_COOKIE = "wax-theme";
export const THEME_MODES: readonly string[] = ["system", "light", "dark"];

/** Concrete scheme applied to the document. */
export type ResolvedTheme = "light" | "dark";

/** Mirrors the resolved scheme into the cookie the server renders <html class> from. */
export function writeThemeCookie(resolved: ResolvedTheme): void {
    try {
        document.cookie = `${THEME_COOKIE}=${resolved}; path=/; max-age=31536000; samesite=lax`;
    } catch {
        // Storage-restricted browsers: the server renders a classless <html>; the
        // preloader still corrects the class before first paint on every load.
    }
}
