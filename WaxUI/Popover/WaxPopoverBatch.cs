using System.Runtime.CompilerServices;
using Microsoft.JSInterop;
using WaxUI.Services;

namespace WaxUI.Popover;

/// <summary>
/// Collects the first sync of closed popovers rendered at the same time into one JS call, so a
/// table with a popover in every row doesn't make a call per row. One per JS runtime.
/// </summary>
internal sealed class WaxPopoverBatch
{
    private static readonly ConditionalWeakTable<IJSRuntime, WaxPopoverBatch> Batches = new();

    private readonly List<Func<object?>> _pending = [];
    private Task? _flush;

    public static WaxPopoverBatch For(IJSRuntime jsRuntime) => Batches.GetOrCreateValue(jsRuntime);

    /// <param name="module">The popover module.</param>
    /// <param name="entry">Builds the popover's entry when the call is made, or null if it no longer applies.</param>
    public Task AddAsync(WaxJsModule module, Func<object?> entry)
    {
        // Runs on the renderer's dispatcher, one caller at a time.
        _pending.Add(entry);
        return _flush ??= FlushAsync(module);
    }

    private async Task FlushAsync(WaxJsModule module)
    {
        // Continues after the current render has run every component's OnAfterRender.
        await Task.Yield();

        var entries = _pending.Select(entry => entry()).OfType<object>().ToArray();
        _pending.Clear();
        _flush = null;

        if (entries.Length > 0)
        {
            await module.InvokeVoidAsync("syncClosed", [entries]);
        }
    }
}
