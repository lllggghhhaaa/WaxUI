using Microsoft.AspNetCore.Components;
using Microsoft.Extensions.Logging;
using Microsoft.JSInterop;

namespace WaxUI.Services;

/// <summary>
/// Prevents the browser default of specific keys inside an element (Scripts/keyboard.ts),
/// which Blazor's all-or-nothing <c>@onkeydown:preventDefault</c> can't express without
/// also swallowing Tab. The component keeps handling the keys through <c>@onkeydown</c>.
/// </summary>
internal sealed class WaxKeyGuard : IAsyncDisposable
{
    private readonly WaxJsModule _js;
    private ElementReference? _element;

    public WaxKeyGuard(IJSRuntime jsRuntime, ILogger? logger = null, ResourceAssetCollection? assets = null) =>
        _js = new WaxJsModule(jsRuntime, WaxModulePaths.Keyboard, logger, assets);

    /// <summary>Navigation keys used by lists, tabs, radio groups and menus.</summary>
    public static readonly string[] NavigationKeys = ["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Home", "End"];

    /// <param name="element">Root whose keydown defaults are guarded.</param>
    /// <param name="keys">KeyboardEvent.key values to prevent.</param>
    /// <param name="when">Optional selector that must match the root or a descendant.</param>
    /// <param name="always">Keys to prevent even while <paramref name="when"/> doesn't match.</param>
    public async Task AttachAsync(ElementReference element, IEnumerable<string> keys, string? when = null, string[]? always = null)
    {
        _element = element;
        await _js.InvokeVoidAsync("attachKeyGuard", element, keys.ToArray(), when, always ?? []);
    }

    public async ValueTask DisposeAsync()
    {
        if (_element is { } element)
        {
            await _js.InvokeVoidAsync("detachKeyGuard", element);
        }
    }
}
