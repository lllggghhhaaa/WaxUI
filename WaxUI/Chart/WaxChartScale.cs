using System.Globalization;
using WaxUI.Dropzone;

namespace WaxUI.Chart;

/// <summary>Value axis with round tick steps that covers every value and always includes zero.</summary>
internal sealed record WaxChartScale(double Min, double Max, IReadOnlyList<double> Ticks)
{
    private const int TargetSteps = 4;

    public static WaxChartScale For(double min, double max, WaxChartUnit unit)
    {
        min = Math.Min(0, min);
        max = Math.Max(0, max);
        if (max - min <= 0) max = 1;

        var step = Step((max - min) / TargetSteps, unit);
        var first = (long)Math.Floor(min / step);
        var last = (long)Math.Ceiling(max / step);

        var ticks = new List<double>();
        for (var i = first; i <= last; i++) ticks.Add(i * step);
        return new WaxChartScale(first * step, last * step, ticks);
    }

    /// <summary>Distance from the top of the plot, in percent.</summary>
    public double Top(double value) => (Max - value) / (Max - Min) * 100;

    public static string Format(double value, WaxChartUnit unit)
    {
        if (unit == WaxChartUnit.Bytes)
            return (value < 0 ? "-" : "") + WaxFileDrop.FormatSize((long)Math.Abs(value));

        var culture = CultureInfo.CurrentCulture;
        return Math.Abs(value) switch
        {
            >= 1e9 => (value / 1e9).ToString("0.##", culture) + "B",
            >= 1e6 => (value / 1e6).ToString("0.##", culture) + "M",
            >= 1e4 => (value / 1e3).ToString("0.##", culture) + "K",
            _ => value.ToString("#,0.##", culture),
        };
    }

    private static double Step(double raw, WaxChartUnit unit)
    {
        if (unit == WaxChartUnit.Number) return Nice(raw);

        // Round within the unit the step falls in. From 100 up, decimal steps would miss the
        // next unit (1,500 GB is not 1.5 TB), so those follow powers of two.
        var scale = 1d;
        while (raw / scale > 512) scale *= 1024;
        var step = raw / scale;
        return scale * (step <= 1 ? 1 : step <= 50 ? Nice(step) : step <= 128 ? 128 : step <= 256 ? 256 : 512);
    }

    /// <summary>Smallest of 1, 2, 5 or 10 times a power of ten that is at least the raw step.</summary>
    private static double Nice(double raw)
    {
        var power = Math.Pow(10, Math.Floor(Math.Log10(raw)));
        var fraction = raw / power;
        return (fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10) * power;
    }
}
