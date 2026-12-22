namespace WaxUI.Breadcrumb;

/// <param name="Label">Visible text.</param>
/// <param name="Href">Link target; items without one render as buttons that raise OnItemClick.</param>
/// <param name="Icon">Optional Lucide icon name.</param>
public record WaxBreadcrumbItem(
    string Label,
    string? Href = null,
    string? Icon = null
);
