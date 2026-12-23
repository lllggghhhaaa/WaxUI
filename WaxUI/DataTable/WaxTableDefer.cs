using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace WaxUI.DataTable;

/// <summary>
/// Renders its content as a child component, which Blazor does after the siblings before
/// it. The table uses that to draw its header once every column has registered itself.
/// </summary>
internal sealed class WaxTableDefer : ComponentBase
{
    [Parameter] public RenderFragment? ChildContent { get; set; }

    protected override void BuildRenderTree(RenderTreeBuilder builder) => builder.AddContent(0, ChildContent);
}
