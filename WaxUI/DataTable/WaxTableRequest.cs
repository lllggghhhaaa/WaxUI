namespace WaxUI.DataTable;

/// <summary>The rows a <see cref="WaxDataTable{TItem}"/> needs from its ItemsProvider.</summary>
/// <param name="StartIndex">Index of the first row, in the requested order.</param>
/// <param name="Count">How many rows to return.</param>
/// <param name="SortKey">SortKey (or Title) of the sorted column; null for the source's own order.</param>
/// <param name="Descending">True to sort from high to low.</param>
/// <param name="CancellationToken">Cancelled when the user scrolls on or sorts before the rows arrive.</param>
public sealed record WaxTableRequest(
    int StartIndex,
    int Count,
    string? SortKey,
    bool Descending,
    CancellationToken CancellationToken);

/// <summary>One slice of rows for a <see cref="WaxDataTable{TItem}"/>.</summary>
/// <param name="Items">The requested rows.</param>
/// <param name="TotalCount">Number of rows in the whole source; sizes the scrollbar.</param>
public sealed record WaxTableResult<TItem>(IReadOnlyCollection<TItem> Items, int TotalCount);

/// <summary>Loads rows on demand as the table scrolls.</summary>
public delegate ValueTask<WaxTableResult<TItem>> WaxTableItemsProvider<TItem>(WaxTableRequest request);
