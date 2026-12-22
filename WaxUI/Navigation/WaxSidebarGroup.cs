namespace WaxUI.Navigation;

/// <param name="Label">Group heading.</param>
/// <param name="Items">Links in the group.</param>
public record WaxSidebarGroup(string Label, List<WaxSidebarItem> Items);