using Microsoft.AspNetCore.Components;

namespace WaxUI.Accordion;

public class WaxAccordionItemData
{
    /// <summary>Header text of the panel.</summary>
    public string Title { get; set; } = string.Empty;

    /// <summary>
    /// Body as raw HTML. Rendered unescaped, so only pass trusted markup; prefer
    /// <see cref="BodyContent"/>, which wins when both are set.
    /// </summary>
    public MarkupString Body { get; set; }

    /// <summary>Body as a render fragment (escaped, can hold components).</summary>
    public RenderFragment? BodyContent { get; set; }
    /// <summary>Optional icon rendered before the title.</summary>
    public RenderFragment? Icon { get; set; }
}