using Microsoft.AspNetCore.Components;
using Microsoft.Extensions.Logging;
using Microsoft.JSInterop;

namespace WaxUI.Services;

/// <summary>
/// Prevents the browser default of specific keys inside an element (Scripts/keyboard.ts),
/// which Blazor's all-or-nothing <c>@onkeydown:preventDefault</c> can't express without
/// also swallowing Tab. The component keeps handling the keys through <c>@onkeydown</c>.
/// <para>
/// The element lists the keys in <c>data-wax-keys</c>, separated by spaces, and the component
/// calls <see cref="LoadAsync"/> after its first render. <c>data-wax-keys-when</c> limits them to
/// while a selector matches the element or a descendant, except for <c>data-wax-keys-always</c>.
/// </para>
/// </summary>
internal static class WaxKeyGuard
{
    /// <summary>Navigation keys used by lists, tabs, radio groups and menus.</summary>
    public const string NavigationKeys = "ArrowDown ArrowUp ArrowLeft ArrowRight Home End";

    /// <summary>The space bar's name in the attributes, where a space separates keys.</summary>
    public const string Space = "Space";

    /// <summary>Loads the script; components on the same page share one import.</summary>
    public static Task LoadAsync(IJSRuntime jsRuntime, ILogger? logger = null, ResourceAssetCollection? assets = null) =>
        new WaxJsModule(jsRuntime, WaxModulePaths.Keyboard, logger, assets).LoadAsync();
}
