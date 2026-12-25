using Microsoft.AspNetCore.Components;

namespace WaxUI.Navigation;

/// <param name="Label">Group heading.</param>
/// <param name="Items">Links in the group.</param>
public record WaxSidebarGroup(string Label, List<WaxSidebarItem> Items)
{
    /// <summary>Content at the end of the heading, such as a button that adds a link.</summary>
    public RenderFragment? Action { get; init; }
}