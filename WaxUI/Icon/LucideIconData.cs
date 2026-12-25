using System.Collections.Concurrent;
using System.Text;

namespace WaxUI;

/// <summary>
/// The built-in icons, from the embedded <c>lucide-icons.txt</c>. An app draws a few dozen of the
/// thousands of icons, so the file stays as it is in memory and only the ones used become strings.
/// </summary>
internal static class LucideIconData
{
    private static readonly Lazy<byte[]> File = new(Load);

    // Only names that exist are added, so it cannot outgrow the icon set.
    private static readonly ConcurrentDictionary<string, string> Used = new(StringComparer.Ordinal);

    /// <summary>SVG content of an icon, or null. Names Lucide has since changed are included.</summary>
    public static string? Find(string name)
    {
        if (Used.TryGetValue(name, out var markup))
        {
            return markup;
        }

        // Each line is "name<tab>markup", or "old name<tab>=current name".
        if (name.AsSpan().ContainsAny('\t', '\n') || ReadLine(name) is not { } value)
        {
            return null;
        }

        markup = value.StartsWith('=') ? Find(value[1..]) : value;
        return markup is null ? null : Used.GetOrAdd(name, markup);
    }

    private static string? ReadLine(string name)
    {
        // The first line is a comment, so a line break precedes every name.
        ReadOnlySpan<byte> file = File.Value;
        var key = Encoding.UTF8.GetBytes($"\n{name}\t");
        var start = file.IndexOf(key);
        if (start < 0)
        {
            return null;
        }

        var line = file[(start + key.Length)..];
        var end = line.IndexOf((byte)'\n');
        return Encoding.UTF8.GetString(end < 0 ? line : line[..end]).TrimEnd('\r');
    }

    private static byte[] Load()
    {
        using var stream = typeof(LucideIconData).Assembly.GetManifestResourceStream("WaxUI.lucide-icons.txt")!;
        var file = new byte[stream.Length];
        stream.ReadExactly(file);
        return file;
    }
}
