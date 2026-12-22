using Microsoft.AspNetCore.Components.Routing;

namespace WaxUI.Navigation;

/// <param name="Href">Link target, relative to the base href.</param>
/// <param name="Label">Visible text.</param>
/// <param name="Icon">Optional Lucide icon name.</param>
/// <param name="Match">How the current URL is matched to highlight the link.</param>
public record WaxSidebarItem(
    string Href,
    string Label,
    string? Icon = null,
    NavLinkMatch Match = NavLinkMatch.Prefix
);