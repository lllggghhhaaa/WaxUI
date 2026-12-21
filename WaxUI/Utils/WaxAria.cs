namespace WaxUI.Utils;

/// <summary>
/// ARIA attribute helpers. Blazor renders a <c>bool</c> attribute value as present-and-empty
/// (true) or omitted (false), but ARIA states need the literal strings "true"/"false".
/// </summary>
internal static class WaxAria
{
    public static string Bool(bool value) => value ? "true" : "false";
}
