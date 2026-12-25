using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Routing;

namespace WaxUI.Navigation;

/// <param name="Href">Link target, relative to the base href. Null for an item that only shows and hides the links under it.</param>
/// <param name="Label">Visible text.</param>
/// <param name="Icon">Optional Lucide icon name.</param>
/// <param name="Match">How the current URL is matched to highlight the link.</param>
public record WaxSidebarItem(
    string? Href,
    string Label,
    string? Icon = null,
    NavLinkMatch Match = NavLinkMatch.Prefix
)
{
    /// <summary>Links under this one, at any depth. They show while the current page is among them, or when the user opens them.</summary>
    public IReadOnlyList<WaxSidebarItem>? Items { get; init; }

    /// <summary>Shows the links under this one from the start.</summary>
    public bool Expanded { get; init; }

    /// <summary>Content shown in place of the icon, such as an avatar.</summary>
    public RenderFragment? Leading { get; init; }
}