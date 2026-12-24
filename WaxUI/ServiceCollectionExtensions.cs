using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using WaxUI.Alert;
using WaxUI.Dialog;
using WaxUI.Menu;
using WaxUI.Popover;
using WaxUI.Services.Theme;

namespace WaxUI;

public static class ServiceCollectionExtensions
{
    /// <summary>
    /// Registers WaxUI's scoped runtime services: theme, dialogs, alerts, popovers and
    /// context menus. Each outlet (<c>WaxDialogOutlet</c>, <c>WaxAlertOutlet</c>,
    /// <c>WaxPopoverOutlet</c>, <c>WaxMenuOutlet</c>) renders what its service opens.
    /// </summary>
    public static IServiceCollection AddWaxUI(this IServiceCollection services)
    {
        services.TryAddScoped<IThemeService, ThemeService>();
        services.TryAddScoped<IWaxDialogService, WaxDialogService>();
        services.TryAddScoped<IWaxAlertService, WaxAlertService>();
        services.TryAddScoped<IWaxPopoverService, WaxPopoverService>();
        services.TryAddScoped<IWaxMenuService, WaxMenuService>();

        return services;
    }

    /// <summary>
    /// Adds icons of your own, such as brand logos, usable by name wherever WaxUI takes an icon.
    /// An icon with a built-in name replaces the built-in one.
    /// </summary>
    /// <param name="services">The service collection.</param>
    /// <param name="icons">
    /// The content of each <c>svg</c> element by icon name, drawn on a 24 by 24 grid. It is
    /// rendered as it is, so never build it from user input.
    /// </param>
    public static IServiceCollection AddWaxIcons(this IServiceCollection services, IReadOnlyDictionary<string, string> icons)
    {
        ArgumentNullException.ThrowIfNull(icons);

        return services.AddSingleton(new WaxIconSet(icons));
    }
}
