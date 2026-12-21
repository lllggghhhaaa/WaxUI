using Microsoft.AspNetCore.Components;
using Microsoft.Extensions.Logging;
using WaxUI.Services;

namespace WaxUI;

public class WaxComponent : ComponentBase
{
    [Parameter] public string Class { get; set; } = string.Empty;
    [Parameter] public string Style { get; set; } = string.Empty;
    
    [Parameter(CaptureUnmatchedValues = true)]
    public Dictionary<string, object>? AdditionalAttributes { get; set; }

    [Inject] private ILoggerFactory LoggerFactory { get; set; } = default!;

    /// <summary>Logger for JS interop diagnostics (see <see cref="WaxJsModule"/>).</summary>
    private protected ILogger InteropLogger => LoggerFactory.CreateLogger(WaxJsModule.LoggerCategory);
}