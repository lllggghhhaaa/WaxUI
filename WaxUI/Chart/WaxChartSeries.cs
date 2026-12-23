using WaxUI.Theme;

namespace WaxUI.Chart;

/// <param name="Name">Series name for the legend, tooltip and data table.</param>
/// <param name="Values">One value per chart label; null leaves a gap.</param>
public sealed record WaxChartSeries(string Name, IReadOnlyList<double?> Values)
{
    /// <summary>Overrides the color the chart assigns by position. Set it when series can be filtered out, so the others keep theirs.</summary>
    public WaxColor? Color { get; init; }
}
