namespace WaxUI.Chart;

public enum WaxChartType
{
    /// <summary>One line per series; best for change over time.</summary>
    Line,
    /// <summary>Lines with a light fill down to zero.</summary>
    Area,
    /// <summary>Bars side by side for each label.</summary>
    Bar,
    /// <summary>Bars stacked into a total. Negative values count as zero.</summary>
    StackedBar
}
