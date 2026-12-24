using System.Globalization;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace WaxUI;

/// <summary>
/// Draws an icon by name: one of <see href="https://lucide.dev/icons">Lucide</see>'s
/// (see <see cref="LucideIcons"/>) or one the app added with
/// <see cref="ServiceCollectionExtensions.AddWaxIcons"/>.
/// </summary>
public sealed partial class LucideIcon : ComponentBase
{
    private string? _drawnName;
    private string _markup = string.Empty;

    /// <summary>Icon name, e.g. <c>"trash"</c> or <c>LucideIcons.Trash</c>. An unknown name draws nothing and logs a warning.</summary>
    [Parameter, EditorRequired] public string? Name { get; set; }
    /// <summary>Width and height in pixels.</summary>
    [Parameter] public int Size { get; set; } = 24;
    /// <summary>CSS classes for the <c>svg</c> element.</summary>
    [Parameter] public string? ClassName { get; set; }
    /// <summary>Accessible name, also shown as a tooltip. Without it the icon is decoration that screen readers skip.</summary>
    [Parameter] public string? Title { get; set; }
    /// <summary>Line color; the text color by default.</summary>
    [Parameter] public string Stroke { get; set; } = "currentColor";
    /// <summary>Line width on the icon's 24-unit grid, so it scales with <see cref="Size"/>.</summary>
    [Parameter] public double StrokeWidth { get; set; } = 2;
    /// <summary>Fill color.</summary>
    [Parameter] public string Fill { get; set; } = "none";

    [Parameter(CaptureUnmatchedValues = true)]
    public IReadOnlyDictionary<string, object>? AdditionalAttributes { get; set; }

    // Not the services themselves: an icon also has to render where neither is registered.
    [Inject] private IServiceProvider Services { get; set; } = default!;

    protected override void OnParametersSet()
    {
        if (Name == _drawnName)
        {
            return;
        }

        _drawnName = Name;
        _markup = Find(Name) ?? string.Empty;
        if (_markup.Length == 0 && !string.IsNullOrEmpty(Name)
            && Services.GetService<ILoggerFactory>() is { } loggers)
        {
            LogUnknownIcon(loggers.CreateLogger("WaxUI.Icon"), Name);
        }
    }

    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        var size = Size.ToString(CultureInfo.InvariantCulture);
        builder.OpenElement(0, "svg");
        builder.AddAttribute(1, "xmlns", "http://www.w3.org/2000/svg");
        builder.AddAttribute(2, "width", size);
        builder.AddAttribute(3, "height", size);
        builder.AddAttribute(4, "viewBox", "0 0 24 24");
        builder.AddAttribute(5, "fill", Fill);
        builder.AddAttribute(6, "stroke", Stroke);
        builder.AddAttribute(7, "stroke-width", StrokeWidth.ToString(CultureInfo.InvariantCulture));
        builder.AddAttribute(8, "stroke-linecap", "round");
        builder.AddAttribute(9, "stroke-linejoin", "round");
        builder.AddAttribute(10, "class", ClassName);
        if (!string.IsNullOrEmpty(Title))
        {
            builder.AddAttribute(11, "role", "img");
        }
        else if (AdditionalAttributes?.ContainsKey("aria-label") != true
                 && AdditionalAttributes?.ContainsKey("aria-labelledby") != true)
        {
            builder.AddAttribute(12, "aria-hidden", "true");
        }

        builder.AddMultipleAttributes(13, AdditionalAttributes);
        if (!string.IsNullOrEmpty(Title))
        {
            builder.OpenElement(14, "title");
            builder.AddContent(15, Title);
            builder.CloseElement();
        }

        builder.AddMarkupContent(16, _markup);
        builder.CloseElement();
    }

    private string? Find(string? name)
    {
        if (string.IsNullOrEmpty(name))
        {
            return null;
        }

        // The app's own icons come first, so it can also replace a built-in one.
        foreach (var set in Services.GetServices<WaxIconSet>().Reverse())
        {
            if (set.Icons.TryGetValue(name, out var markup))
            {
                return markup;
            }
        }

        return LucideIconData.Icons.GetValueOrDefault(name);
    }

    [LoggerMessage(LogLevel.Warning, "There is no icon named \"{Name}\".")]
    private static partial void LogUnknownIcon(ILogger logger, string name);
}
