namespace WaxUI.Utils;

/// <summary>
/// ARIA attribute helpers. Blazor renders a <c>bool</c> attribute value as present-and-empty
/// (true) or omitted (false), but ARIA states need the literal strings "true"/"false".
/// </summary>
internal static class WaxAria
{
    public static string Bool(bool value) => value ? "true" : "false";

    /// <summary>
    /// The aria-* attributes, for the control inside a component whose root is only a wrapper:
    /// on the wrapper, a name such as aria-label would not reach the control.
    /// </summary>
    public static Dictionary<string, object>? Control(IReadOnlyDictionary<string, object>? attributes) =>
        Where(attributes, aria: true);

    /// <summary>Everything <see cref="Control"/> leaves out, for the wrapper.</summary>
    public static Dictionary<string, object>? Wrapper(IReadOnlyDictionary<string, object>? attributes) =>
        Where(attributes, aria: false);

    private static Dictionary<string, object>? Where(IReadOnlyDictionary<string, object>? attributes, bool aria) =>
        attributes?.Where(a => a.Key.StartsWith("aria-", StringComparison.OrdinalIgnoreCase) == aria)
            .ToDictionary(a => a.Key, a => a.Value);
}
