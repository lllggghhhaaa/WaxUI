namespace WaxUI.Services.Theme;

/// <summary>
/// Reads and changes the user's theme preference (light, dark or system). Registered by AddWaxUI.
/// </summary>
public interface IThemeService
{
    /// <summary>The stored preference; System until InitializeAsync has read it.</summary>
    ThemeMode CurrentTheme { get; }

    /// <summary>Raised whenever the preference changes, from any component.</summary>
    event Action? ThemeChanged;

    /// <summary>Reads the stored preference from the browser. Call it after the first render.</summary>
    Task InitializeAsync();

    /// <summary>Stores and applies a preference.</summary>
    Task SetThemeAsync(ThemeMode theme);

    /// <summary>Switches between light and dark, resolving System to the current OS scheme first.</summary>
    Task ToggleDarkLightAsync();
}