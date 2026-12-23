using System.Globalization;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace WaxUI.DataTable;

/// <summary>Describes one column of the surrounding <see cref="WaxDataTable{TItem}"/>; renders nothing itself.</summary>
public sealed class WaxDataColumn<TItem> : ComponentBase
{
    [CascadingParameter] internal WaxDataTable<TItem>? Table { get; set; }

    /// <summary>Header text.</summary>
    [Parameter, EditorRequired] public string Title { get; set; } = string.Empty;

    /// <summary>The cell's value: its text unless ChildContent is set, and the sort value unless SortBy is set.</summary>
    [Parameter] public Func<TItem, object?>? Value { get; set; }

    /// <summary>Custom cell markup for a row.</summary>
    [Parameter] public RenderFragment<TItem>? ChildContent { get; set; }

    /// <summary>.NET format string applied to Value, e.g. "N0" or "yyyy-MM-dd".</summary>
    [Parameter] public string? Format { get; set; }

    /// <summary>Lets the user sort by this column.</summary>
    [Parameter] public bool Sortable { get; set; }

    /// <summary>Sort value when it differs from Value, e.g. bytes behind a formatted size. Only used with Items.</summary>
    [Parameter] public Func<TItem, object?>? SortBy { get; set; }

    /// <summary>Name sent to ItemsProvider when sorting; defaults to Title.</summary>
    [Parameter] public string? SortKey { get; set; }

    /// <summary>Sorts the table by this column until the user picks another.</summary>
    [Parameter] public WaxSortDirection? InitialSort { get; set; }

    /// <summary>Horizontal alignment. Use End for numbers.</summary>
    [Parameter] public WaxColumnAlign Align { get; set; } = WaxColumnAlign.Start;

    /// <summary>Uses fixed-width digits, so numbers, sizes and dates line up from row to row. On by default for End-aligned columns with a Value.</summary>
    [Parameter] public bool? Numeric { get; set; }

    /// <summary>CSS width, e.g. "8rem" or "20%". Columns without one share the remaining space.</summary>
    [Parameter] public string? Width { get; set; }

    /// <summary>Keeps clicks and keys in this column from triggering OnRowClick. Set it on columns with buttons.</summary>
    [Parameter] public bool StopRowClick { get; set; }

    internal string Key => SortKey ?? Title;

    internal bool IsNumeric => Numeric ?? (Align == WaxColumnAlign.End && ChildContent is null);

    internal Func<TItem, object?>? SortSelector => SortBy ?? Value;

    internal string? Text(TItem item) => Value?.Invoke(item) switch
    {
        null => null,
        IFormattable f => f.ToString(Format, CultureInfo.CurrentCulture),
        var other => other.ToString(),
    };

    protected override void OnParametersSet()
    {
        if (Table is null)
            throw new InvalidOperationException($"{nameof(WaxDataColumn<>)} must be placed inside a WaxDataTable.");
        if (Value is null && ChildContent is null)
            throw new InvalidOperationException($"Column '{Title}' needs a Value or ChildContent.");
    }

    // Registers on every render pass, so conditional columns keep their position.
    protected override void BuildRenderTree(RenderTreeBuilder builder) => Table!.AddColumn(this);
}
