using System.Globalization;
using System.Text;

namespace WaxUI.Chart;

/// <summary>SVG path data for lines in a 100 x 100 viewBox stretched over the plot.</summary>
internal static class WaxChartPath
{
    /// <summary>Horizontal position of a point in percent; a single point is centred.</summary>
    public static double X(int index, int count) => count <= 1 ? 50 : index * 100d / (count - 1);

    /// <summary>Line through the values, broken at nulls.</summary>
    public static string Line(IReadOnlyList<double?> values, int count, WaxChartScale scale, bool smooth)
    {
        var path = new StringBuilder();
        foreach (var (start, end) in Runs(values, count))
        {
            Append(path, 'M', X(start, count), scale.Top(values[start]!.Value));
            Through(path, values, count, scale, start, end, smooth);

            // A lone point still shows: round caps turn a zero-length line into a dot.
            if (start == end) path.Append("h0");
        }

        return path.ToString();
    }

    /// <summary>The line's runs closed at the baseline, given in percent from the top.</summary>
    public static string Area(IReadOnlyList<double?> values, int count, WaxChartScale scale, double baseline, bool smooth)
    {
        var path = new StringBuilder();
        foreach (var (start, end) in Runs(values, count))
        {
            Append(path, 'M', X(start, count), baseline);
            Append(path, 'L', X(start, count), scale.Top(values[start]!.Value));
            Through(path, values, count, scale, start, end, smooth);
            Append(path, 'L', X(end, count), baseline);
            path.Append('Z');
        }

        return path.ToString();
    }

    /// <summary>The last point as a zero-length line, which round caps turn into a dot; empty without values.</summary>
    public static string LastPoint(IReadOnlyList<double?> values, WaxChartScale scale)
    {
        var path = new StringBuilder();
        foreach (var (_, end) in Runs(values, values.Count).TakeLast(1))
        {
            Append(path, 'M', X(end, values.Count), scale.Top(values[end]!.Value));
            path.Append("h0");
        }

        return path.ToString();
    }

    /// <summary>Continues from the run's first point through the others.</summary>
    private static void Through(StringBuilder path, IReadOnlyList<double?> values, int count, WaxChartScale scale, int start, int end, bool smooth)
    {
        double Y(int i) => scale.Top(values[i]!.Value);

        if (!smooth || end - start < 2)
        {
            for (var i = start + 1; i <= end; i++) Append(path, 'L', X(i, count), Y(i));
            return;
        }

        // Monotone cubic: the harmonic mean of the neighbouring slopes, and flat at peaks, so the
        // curve never rises above or drops below the values it connects.
        double Slope(int i) => Y(i + 1) - Y(i);
        double Tangent(int i)
        {
            if (i == start) return Slope(i);
            if (i == end) return Slope(i - 1);
            var (before, after) = (Slope(i - 1), Slope(i));
            return before * after <= 0 ? 0 : 2 * before * after / (before + after);
        }

        var third = (X(start + 1, count) - X(start, count)) / 3;
        for (var i = start; i < end; i++)
        {
            Append(path, 'C', X(i, count) + third, Y(i) + Tangent(i) / 3);
            Append(path, ' ', X(i + 1, count) - third, Y(i + 1) - Tangent(i + 1) / 3);
            Append(path, ' ', X(i + 1, count), Y(i + 1));
        }
    }

    private static IEnumerable<(int Start, int End)> Runs(IReadOnlyList<double?> values, int count)
    {
        var start = -1;
        var length = Math.Min(count, values.Count);
        for (var i = 0; i <= length; i++)
        {
            var hasValue = i < length && values[i] is { } v && double.IsFinite(v);
            if (hasValue && start < 0) start = i;
            else if (!hasValue && start >= 0)
            {
                yield return (start, i - 1);
                start = -1;
            }
        }
    }

    private static void Append(StringBuilder path, char command, double x, double y) =>
        path.Append(CultureInfo.InvariantCulture, $"{command}{x:0.###} {y:0.###}");
}
