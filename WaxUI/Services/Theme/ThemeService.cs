using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.JSInterop;

namespace WaxUI.Services.Theme;

/// <summary>
/// Default <see cref="IThemeService"/>: persists the theme preference through
/// Scripts/theme.ts and applies it to the document. State is committed only after the
/// browser side succeeded, so <see cref="CurrentTheme"/> never runs ahead of the page.
/// </summary>
public sealed class ThemeService : IThemeService, IAsyncDisposable
{
    private readonly WaxJsModule _js;

    public ThemeService(IJSRuntime js)
        : this(js, NullLoggerFactory.Instance)
    {
    }

    public ThemeService(IJSRuntime js, ILoggerFactory loggerFactory)
    {
        ArgumentNullException.ThrowIfNull(loggerFactory);
        _js = new WaxJsModule(js, WaxModulePaths.Theme, loggerFactory.CreateLogger(WaxJsModule.LoggerCategory));
    }

    public ThemeMode CurrentTheme { get; private set; } = ThemeMode.System;

    public event Action? ThemeChanged;

    public async Task InitializeAsync()
    {
        // During prerendering the calls don't run (ThemePreloader.razor has already applied
        // the stored theme before hydration); nothing is committed until they do.
        var (read, value) = await _js.TryInvokeAsync<string?>("getTheme");
        if (!read) return;

        var theme = ThemeMode.System;

        // IsDefined: TryParse also accepts numbers ("7") and flag combinations.
        if (Enum.TryParse<ThemeMode>(value, true, out var stored) && Enum.IsDefined(stored))
            theme = stored;

        var (applied, _) = await _js.TryInvokeAsync<object?>("applyTheme", theme.ToString());
        if (!applied) return;

        Commit(theme);
    }

    public async Task SetThemeAsync(ThemeMode theme)
    {
        var (applied, _) = await _js.TryInvokeAsync<object?>("setTheme", theme.ToString());
        if (!applied) return;

        // Commit only after persistence + DOM application succeeded.
        Commit(theme);
    }

    public async Task ToggleDarkLightAsync()
    {
        switch (CurrentTheme)
        {
            case ThemeMode.Dark:
                await SetThemeAsync(ThemeMode.Light);
                return;
            case ThemeMode.Light:
                await SetThemeAsync(ThemeMode.Dark);
                return;
            default:
                // System mode: toggle away from whichever scheme the OS currently resolves to.
                var (read, system) = await _js.TryInvokeAsync<string>("getSystemTheme");
                if (!read) return;

                await SetThemeAsync(string.Equals(system, "dark", StringComparison.OrdinalIgnoreCase)
                    ? ThemeMode.Light
                    : ThemeMode.Dark);
                return;
        }
    }

    public ValueTask DisposeAsync() => _js.DisposeAsync();

    private void Commit(ThemeMode theme)
    {
        CurrentTheme = theme;
        ThemeChanged?.Invoke();
    }
}
