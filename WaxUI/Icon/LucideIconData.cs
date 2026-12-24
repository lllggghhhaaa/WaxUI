using System.Collections.Frozen;

namespace WaxUI;

/// <summary>The built-in icons, read from the embedded <c>lucide-icons.txt</c> on first use.</summary>
internal static class LucideIconData
{
    private static readonly Lazy<FrozenDictionary<string, string>> Loaded = new(Load);

    /// <summary>SVG content by icon name. Names Lucide has since changed are included.</summary>
    public static FrozenDictionary<string, string> Icons => Loaded.Value;

    private static FrozenDictionary<string, string> Load()
    {
        using var stream = typeof(LucideIconData).Assembly.GetManifestResourceStream("WaxUI.lucide-icons.txt")!;
        using var reader = new StreamReader(stream);
        var icons = new Dictionary<string, string>(StringComparer.Ordinal);
        var renamed = new List<(string Name, string Target)>();
        while (reader.ReadLine() is { } line)
        {
            // "name<tab>markup", or "old name<tab>=current name".
            var tab = line.IndexOf('\t');
            if (tab < 0)
            {
                continue;
            }

            var name = line[..tab];
            if (line[tab + 1] == '=')
            {
                renamed.Add((name, line[(tab + 2)..]));
            }
            else
            {
                icons[name] = line[(tab + 1)..];
            }
        }

        foreach (var (name, target) in renamed)
        {
            icons[name] = icons[target];
        }

        return icons.ToFrozenDictionary(StringComparer.Ordinal);
    }
}
