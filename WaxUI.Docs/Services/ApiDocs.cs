using System.Collections.Concurrent;
using System.Reflection;
using System.Text;
using System.Text.RegularExpressions;
using System.Xml.Linq;
using Microsoft.AspNetCore.Components;

namespace WaxUI.Docs.Services;

/// <summary>A member of a service interface: its C#-style signature and doc summary.</summary>
public sealed record ApiMember(string Kind, string Signature, string? Description);

public sealed record ApiParameter(
    string Name,
    string Type,
    string? Default,
    string? Description,
    bool Required,
    IReadOnlyList<string> Values);

/// <summary>
/// Builds a component's parameter reference by reflection, with descriptions from the
/// library's XML documentation file (GenerateDocumentationFile in WaxUI.csproj).
/// </summary>
public static partial class ApiDocs
{
    private static readonly ConcurrentDictionary<Type, IReadOnlyList<ApiParameter>> Cache = new();
    private static readonly Lazy<IReadOnlyDictionary<string, string>> Summaries = new(LoadSummaries);

    // Not thread-safe, and pages render in parallel, so each use gets its own.
    private static NullabilityInfoContext Nullability => new();

    public static IReadOnlyList<ApiParameter> For(Type component) => Cache.GetOrAdd(component, Build);

    /// <summary>Methods, properties and events of a service interface, in declaration order.</summary>
    public static IReadOnlyList<ApiMember> Members(Type service)
    {
        const BindingFlags flags = BindingFlags.Public | BindingFlags.Instance | BindingFlags.DeclaredOnly;
        var members = new List<(int Token, ApiMember Member)>();

        // Events and properties first, then methods; each kind in declaration order.
        foreach (var e in service.GetEvents(flags))
            members.Add((0, new ApiMember("event", $"event {Format(Nullability.Create(e))} {e.Name}", Doc($"E:{DocId(service)}.{e.Name}"))));

        foreach (var p in service.GetProperties(flags))
            members.Add((1, new ApiMember("property", $"{Format(Nullability.Create(p))} {p.Name}", Doc($"P:{DocId(service)}.{p.Name}"))));

        foreach (var m in service.GetMethods(flags).Where(m => !m.IsSpecialName))
        {
            var generics = m.IsGenericMethod ? $"<{string.Join(", ", m.GetGenericArguments().Select(a => a.Name))}>" : "";
            var parameters = string.Join(", ", m.GetParameters().Select(p =>
                $"{Format(Nullability.Create(p))} {p.Name}{(p.HasDefaultValue ? " = " + (FormatLiteral(p.DefaultValue) ?? "null") : "")}"));
            var signature = $"{Format(Nullability.Create(m.ReturnParameter))} {m.Name}{generics}({parameters})";

            var arity = m.IsGenericMethod ? $"``{m.GetGenericArguments().Length}" : "";
            var args = m.GetParameters().Length == 0 ? "" : $"({string.Join(",", m.GetParameters().Select(p => DocId(p.ParameterType)))})";
            members.Add((2, new ApiMember("method", signature, Doc($"M:{DocId(service)}.{m.Name}{arity}{args}"))));
        }

        // OrderBy is stable, so declaration order within each kind is kept.
        return members.OrderBy(m => m.Token).Select(m => m.Member).ToList();
    }

    /// <summary>A type with its nullable annotations, including those of generic arguments.</summary>
    private static string Format(NullabilityInfo info)
    {
        var type = info.Type;
        if (type == typeof(void)) return "void";
        if (Nullable.GetUnderlyingType(type) is { } inner) return FormatType(inner, nullable: false) + "?";

        string name;
        if (type.IsArray && info.ElementType is { } element) name = Format(element) + "[]";
        else if (type.IsGenericType && !type.IsGenericParameter)
        {
            var definition = type.Name[..type.Name.IndexOf('`')];
            name = $"{definition}<{string.Join(", ", info.GenericTypeArguments.Select(Format))}>";
        }
        else name = FormatType(type, nullable: false);

        return !type.IsValueType && info.ReadState == NullabilityState.Nullable ? name + "?" : name;
    }

    private static string? FormatLiteral(object? value) => value switch
    {
        null => null,
        bool b => b ? "true" : "false",
        string s => $"\"{s}\"",
        Enum e => $"{e.GetType().Name}.{e}",
        _ => Convert.ToString(value, System.Globalization.CultureInfo.InvariantCulture),
    };

    private static string? Doc(string id) => Summaries.Value.GetValueOrDefault(id);

    /// <summary>The XML documentation ID form of a type, e.g. System.Nullable{System.TimeSpan}.</summary>
    private static string DocId(Type type)
    {
        if (type.IsGenericParameter) return (type.DeclaringMethod is null ? "`" : "``") + type.GenericParameterPosition;
        if (type.IsByRef) return DocId(type.GetElementType()!) + "@";
        if (type.IsArray) return DocId(type.GetElementType()!) + "[]";

        if (type.IsGenericType && !type.IsGenericTypeDefinition)
        {
            var definition = type.GetGenericTypeDefinition();
            var name = definition.FullName!;
            name = name[..name.IndexOf('`')].Replace('+', '.');
            return $"{name}{{{string.Join(",", type.GetGenericArguments().Select(DocId))}}}";
        }

        return (type.FullName ?? type.Name).Replace('+', '.');
    }

    /// <summary>Display name for a component type, e.g. WaxSelect&lt;TValue&gt;.</summary>
    public static string ComponentName(Type component) => FormatType(component, nullable: false);

    /// <summary>Components list their [Parameter]s; other types (options, item records) their settable properties.</summary>
    public static bool IsComponent(Type type) => typeof(IComponent).IsAssignableFrom(type);

    private static IReadOnlyList<ApiParameter> Build(Type type)
    {
        var defaults = CreateForDefaults(type);
        var component = IsComponent(type);

        return type.GetProperties(BindingFlags.Public | BindingFlags.Instance)
            .Select(p => (Property: p, Attribute: p.GetCustomAttribute<ParameterAttribute>()))
            .Where(x => component ? x.Attribute is not null : x.Property.SetMethod?.IsPublic == true && x.Property.GetIndexParameters().Length == 0)
            // Own members first (declaration order), then those inherited from bases.
            .OrderBy(x => InheritanceDepth(type, x.Property.DeclaringType!))
            .ThenBy(x => x.Property.MetadataToken)
            .Select(x => Describe(x.Property, x.Attribute, defaults))
            .ToList();
    }

    private static ApiParameter Describe(PropertyInfo property, ParameterAttribute? attribute, object? defaults)
    {
        var type = property.PropertyType;
        var underlying = Nullable.GetUnderlyingType(type) ?? type;

        var description = Summary(property);
        if (attribute?.CaptureUnmatchedValues == true)
            description ??= "Any other attributes, rendered on the root element.";

        return new ApiParameter(
            property.Name,
            Format(Nullability.Create(property)),
            FormatDefault(defaults is null ? null : SafeGet(property, defaults), underlying),
            description,
            property.GetCustomAttribute<EditorRequiredAttribute>() is not null
                || property.GetCustomAttribute<System.Runtime.CompilerServices.RequiredMemberAttribute>() is not null,
            underlying.IsEnum ? Enum.GetNames(underlying) : []);
    }

    private static int InheritanceDepth(Type component, Type declaring)
    {
        var depth = 0;
        for (var t = component; t is not null && !IsSame(t, declaring); t = t.BaseType) depth++;
        return depth;
    }

    private static bool IsSame(Type a, Type b) =>
        a == b || (a.IsGenericType && b.IsGenericType && a.GetGenericTypeDefinition() == b.GetGenericTypeDefinition());

    /// <summary>An instance to read initial property values from; generic components are closed over object.</summary>
    private static object? CreateForDefaults(Type component)
    {
        try
        {
            var type = component.IsGenericTypeDefinition
                ? component.MakeGenericType(component.GetGenericArguments().Select(_ => typeof(object)).ToArray())
                : component;
            return Activator.CreateInstance(type);
        }
        catch
        {
            return null;
        }
    }

    private static object? SafeGet(PropertyInfo property, object instance)
    {
        try
        {
            var closed = instance.GetType().GetProperty(property.Name, BindingFlags.Public | BindingFlags.Instance);
            return closed?.GetValue(instance);
        }
        catch
        {
            return null;
        }
    }

    private static string? FormatDefault(object? value, Type type)
    {
        if (value is null) return null;
        if (typeof(Delegate).IsAssignableFrom(type) || type.Name.StartsWith("EventCallback", StringComparison.Ordinal)) return null;

        return value switch
        {
            bool b => b ? "true" : "false",
            string { Length: 0 } => null,
            string s => $"\"{s}\"",
            Enum e => $"{e.GetType().Name}.{e}",
            System.Collections.ICollection { Count: 0 } => null,
            IFormattable f => f.ToString(null, System.Globalization.CultureInfo.InvariantCulture),
            _ => null,
        };
    }

    private static string FormatType(Type type, bool nullable)
    {
        if (type == typeof(void)) return "void";
        if (Nullable.GetUnderlyingType(type) is { } inner) return FormatType(inner, nullable: false) + "?";

        var name = type switch
        {
            _ when type == typeof(string) => "string",
            _ when type == typeof(bool) => "bool",
            _ when type == typeof(int) => "int",
            _ when type == typeof(long) => "long",
            _ when type == typeof(double) => "double",
            _ when type == typeof(float) => "float",
            _ when type == typeof(decimal) => "decimal",
            _ when type == typeof(object) => "object",
            _ when type.IsGenericParameter => type.Name,
            _ when type.IsArray => FormatType(type.GetElementType()!, nullable: false) + "[]",
            _ when type.IsGenericType => GenericName(type),
            _ => type.Name,
        };

        return nullable ? name + "?" : name;
    }

    private static string GenericName(Type type)
    {
        var name = type.Name[..type.Name.IndexOf('`')];
        var args = type.GetGenericArguments().Select(a => FormatType(a, nullable: false));
        return $"{name}<{string.Join(", ", args)}>";
    }

    private static string? Summary(PropertyInfo property)
    {
        var declaring = property.DeclaringType!;
        if (declaring.IsGenericType) declaring = declaring.GetGenericTypeDefinition();
        return Summaries.Value.GetValueOrDefault($"P:{declaring.FullName!.Replace('+', '.')}.{property.Name}");
    }

    private static IReadOnlyDictionary<string, string> LoadSummaries()
    {
        var path = Path.ChangeExtension(typeof(WaxComponent).Assembly.Location, ".xml");
        if (!File.Exists(path)) return new Dictionary<string, string>();

        return XDocument.Load(path).Descendants("member")
            .Select(m => (Name: (string?)m.Attribute("name"), Summary: m.Element("summary")))
            .Where(m => m.Name is not null && m.Summary is not null)
            .GroupBy(m => m.Name!)
            .ToDictionary(g => g.Key, g => Flatten(g.First().Summary!));
    }

    /// <summary>Doc-comment XML to plain text: cref targets by short name, code and refs inline.</summary>
    private static string Flatten(XElement element)
    {
        var text = new StringBuilder();
        foreach (var node in element.Nodes())
        {
            text.Append(node switch
            {
                XText t => t.Value,
                XElement { Name.LocalName: "see" or "seealso" } e =>
                    (string?)e.Attribute("langword")
                    ?? ShortCref((string?)e.Attribute("cref") ?? (string?)e.Attribute("href") ?? e.Value),
                XElement { Name.LocalName: "paramref" or "typeparamref" } e => (string?)e.Attribute("name") ?? "",
                XElement e => Flatten(e),
                _ => "",
            });
        }

        return Whitespace().Replace(text.ToString(), " ").Trim();
    }

    /// <summary>"T:WaxUI.Dialog.WaxDialog" → "WaxDialog"; members keep their type: "WaxDialog.Open".</summary>
    private static string ShortCref(string cref)
    {
        var isType = cref.StartsWith("T:", StringComparison.Ordinal) || !cref.Contains(':');
        var name = (cref.Contains(':') ? cref[(cref.IndexOf(':') + 1)..] : cref).Split('(')[0];
        var parts = name.Split('.');
        var last = parts[^1].Split('`')[0];
        return isType || parts.Length < 2 ? last : $"{parts[^2].Split('`')[0]}.{last}";
    }

    [GeneratedRegex(@"\s+")]
    private static partial Regex Whitespace();
}
