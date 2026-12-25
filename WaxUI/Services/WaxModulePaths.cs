using Microsoft.AspNetCore.Components;

namespace WaxUI.Services;

/// <summary>
/// Static asset paths of the generated browser modules in <c>wwwroot/js</c>. Kept in one
/// place so every runtime feature imports its module through the same convention.
/// </summary>
internal static class WaxModulePaths
{
    /// <summary>
    /// Maps a module path to the app's fingerprinted URL (e.g. menu.g.krx4buhrbh.js) when the
    /// app serves static assets through MapStaticAssets, so browsers can cache modules
    /// forever and still pick up a new WaxUI version immediately. Falls back to the plain
    /// path without an asset collection or when the asset isn't fingerprinted.
    /// </summary>
    public static string Resolve(ResourceAssetCollection? assets, string path)
    {
        if (assets is null) return path;

        var key = path.StartsWith("./", StringComparison.Ordinal) ? path[2..] : path;
        var resolved = assets[key];

        return string.IsNullOrEmpty(resolved) || string.Equals(resolved, key, StringComparison.Ordinal)
            ? path
            : "./" + resolved.TrimStart('/');
    }

    public const string Chart = "./_content/WaxUI/js/chart.g.js";
    public const string ColorPicker = "./_content/WaxUI/js/colorPicker.g.js";
    public const string Dialog = "./_content/WaxUI/js/dialog.g.js";
    public const string Dropzone = "./_content/WaxUI/js/dropzone.g.js";
    public const string Keyboard = "./_content/WaxUI/js/keyboard.g.js";
    public const string Menu = "./_content/WaxUI/js/menu.g.js";
    public const string Popover = "./_content/WaxUI/js/popover.g.js";
    public const string Theme = "./_content/WaxUI/js/theme.g.js";
    public const string Tooltip = "./_content/WaxUI/js/tooltip.g.js";
    public const string Upload = "./_content/WaxUI/js/upload.g.js";
}
