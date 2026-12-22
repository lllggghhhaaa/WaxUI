using Microsoft.AspNetCore.Components;
using Microsoft.Extensions.Logging;
using WaxUI.Services;

namespace WaxUI;

public class WaxComponent : ComponentBase
{
    /// <summary>Extra CSS classes for the root element, merged with the component's own (conflicting utilities are replaced).</summary>
    [Parameter] public string Class { get; set; } = string.Empty;
    /// <summary>Inline styles for the root element.</summary>
    [Parameter] public string Style { get; set; } = string.Empty;
    
    [Parameter(CaptureUnmatchedValues = true)]
    public Dictionary<string, object>? AdditionalAttributes { get; set; }

    [Inject] private ILoggerFactory LoggerFactory { get; set; } = default!;

    /// <summary>Logger for JS interop diagnostics (see <see cref="WaxJsModule"/>).</summary>
    private protected ILogger InteropLogger => LoggerFactory.CreateLogger(WaxJsModule.LoggerCategory);
}