using Microsoft.AspNetCore.Components;
using Microsoft.Extensions.Logging;
using Microsoft.JSInterop;

namespace WaxUI.Services;

/// <summary>
/// Positions a component's dropdown panel next to its trigger (Scripts/popover.ts,
/// anchorDropdown): fixed positioning with flip/shift, so the panel isn't clipped by
/// overflow-hidden ancestors such as a dialog card and opens upward near the bottom of
/// the viewport. The panel must render with <see cref="HiddenStyle"/>; the script reveals
/// it once placed. Call <see cref="SyncAsync"/> from OnAfterRenderAsync.
/// </summary>
internal sealed class WaxDropdownAnchor : IAsyncDisposable
{
    /// <summary>Inline style for the panel until the script has positioned it.</summary>
    public const string HiddenStyle = "visibility:hidden";

    private readonly WaxJsModule _js;
    private readonly string _key = $"wax-dropdown-{Guid.NewGuid():N}";
    private bool _anchored;

    public WaxDropdownAnchor(IJSRuntime jsRuntime, ILogger? logger = null, ResourceAssetCollection? assets = null) =>
        _js = new WaxJsModule(jsRuntime, WaxModulePaths.Popover, logger, assets);

    /// <summary>Anchors the panel to the trigger while open and releases it when closed.</summary>
    /// <param name="open">Whether the panel is currently rendered.</param>
    /// <param name="trigger">Element the panel is placed against.</param>
    /// <param name="panel">The floating panel.</param>
    /// <param name="backdrop">Optional click-catching backdrop, stretched over the viewport.</param>
    /// <param name="placement">Popover placement name, e.g. "bottom-start" or "bottom-end".</param>
    /// <param name="offset">Gap between trigger and panel, in pixels.</param>
    /// <param name="matchWidth">Panel takes the trigger's width.</param>
    /// <param name="fitHeight">Scrollable panel that may shrink when neither side has room.</param>
    public async Task SyncAsync(
        bool open,
        ElementReference trigger,
        ElementReference panel,
        ElementReference? backdrop,
        string placement = "bottom-start",
        int offset = 8,
        bool matchWidth = false,
        bool fitHeight = false)
    {
        if (open == _anchored) return;
        _anchored = open;

        if (open)
        {
            await _js.InvokeVoidAsync("anchorDropdown", _key, trigger, panel, backdrop,
                new { placement, offset, matchWidth, fitHeight });
        }
        else
        {
            await _js.InvokeVoidAsync("releaseDropdown", _key);
        }
    }

    /// <summary>Scrolls the open panel so that the option is visible.</summary>
    public Task RevealAsync(ElementReference panel, string optionId) =>
        _js.InvokeVoidAsync("revealOption", panel, optionId);

    public async ValueTask DisposeAsync()
    {
        if (_anchored)
        {
            _anchored = false;
            await _js.InvokeVoidAsync("releaseDropdown", _key);
        }
    }
}
