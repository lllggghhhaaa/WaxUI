using Microsoft.AspNetCore.Components;

namespace WaxUI.Tabs;

/// <param name="Label">Tab text.</param>
/// <param name="Content">Panel content shown while the tab is selected.</param>
/// <param name="Icon">Optional Lucide icon name.</param>
public record WaxTabItem(string? Label, RenderFragment Content, string? Icon = null)
{
    /// <summary>Shows the tab but prevents selecting it.</summary>
    public bool Disabled { get; init; }

    /// <summary>Custom icon markup; takes precedence over Icon.</summary>
    public RenderFragment? IconContent { get; init; }
}
