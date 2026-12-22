using System.Collections.Concurrent;
using System.Collections.Frozen;
using System.Reflection;

namespace WaxUI.Docs.Services;

/// <summary>
/// Source of the demo components under Components/Demos, embedded at build time (see
/// WaxUI.Docs.csproj), so the code tab shows exactly the file that renders the preview.
/// </summary>
public sealed class DemoSources
{
    private const string DemoNamespace = "WaxUI.Docs.Components.Demos";
    private const string ResourcePrefix = "demo:";

    private static readonly Assembly Assembly = typeof(DemoSources).Assembly;

    private readonly FrozenDictionary<string, string> _resources = Assembly.GetManifestResourceNames()
        .Where(name => name.StartsWith(ResourcePrefix, StringComparison.Ordinal))
        .ToFrozenDictionary(name => name[ResourcePrefix.Length..].Replace('\\', '/'), StringComparer.Ordinal);

    private readonly ConcurrentDictionary<Type, string> _highlighted = new();

    /// <summary>Resolves a demo component by its full type name (render-mode parameters must be serializable).</summary>
    public Type Resolve(string typeName) =>
        Assembly.GetType(typeName) is { } type && type.Namespace?.StartsWith(DemoNamespace, StringComparison.Ordinal) == true
            ? type
            : throw new ArgumentException($"'{typeName}' is not a demo component.", nameof(typeName));

    public string GetSource(Type demo)
    {
        var folder = demo.Namespace!.Length > DemoNamespace.Length
            ? demo.Namespace[(DemoNamespace.Length + 1)..].Replace('.', '/') + "/"
            : string.Empty;

        if (!_resources.TryGetValue($"{folder}{demo.Name}", out var resource))
            throw new InvalidOperationException($"No embedded source for demo {demo.FullName}.");

        using var stream = Assembly.GetManifestResourceStream(resource)!;
        using var reader = new StreamReader(stream);
        return reader.ReadToEnd().Trim();
    }

    public string GetHighlightedSource(Type demo) =>
        _highlighted.GetOrAdd(demo, type => CodeHighlighter.Highlight(GetSource(type)));
}
