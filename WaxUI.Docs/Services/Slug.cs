using System.Text.RegularExpressions;

namespace WaxUI.Docs.Services;

public static partial class Slug
{
    /// <summary>"From Code (Service)" → "from-code-service".</summary>
    public static string From(string text) => NonWord().Replace(text.ToLowerInvariant(), "-").Trim('-');

    [GeneratedRegex("[^a-z0-9]+")]
    private static partial Regex NonWord();
}
