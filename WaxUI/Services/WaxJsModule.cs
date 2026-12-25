using System.Runtime.CompilerServices;
using Microsoft.AspNetCore.Components;
using Microsoft.Extensions.Logging;
using Microsoft.JSInterop;

namespace WaxUI.Services;

/// <summary>
/// Lazy ES-module bridge shared by WaxUI's runtime features. The module is imported on
/// first use and shared by every component on the same JS runtime (one circuit, web view or
/// WebAssembly app), so there is nothing to dispose; every call degrades to <c>default</c> when JS is
/// unavailable (prerendering, a disconnected circuit or a failing module call) so
/// components never have to wrap interop in their own guards.
/// <para>
/// Failures that point at a real problem (the module failing to load, or a JS error
/// thrown by an export) are logged as warnings under the "WaxUI.Interop" category;
/// expected conditions (prerendering, disconnected circuits) are not.
/// </para>
/// </summary>
internal sealed partial class WaxJsModule
{
    /// <summary>Logger category used for interop diagnostics.</summary>
    public const string LoggerCategory = "WaxUI.Interop";

    // Weak keys: the modules go away with their JS runtime.
    private static readonly ConditionalWeakTable<IJSRuntime, Dictionary<string, Task<IJSObjectReference>>> Modules = new();

    private readonly IJSRuntime _jsRuntime;
    private readonly string _modulePath;
    private readonly ILogger? _logger;
    private bool _unavailable;

    /// <param name="jsRuntime">The component's JS runtime.</param>
    /// <param name="modulePath">Module path relative to the app, usually a <see cref="WaxModulePaths"/> constant.</param>
    /// <param name="logger">Receives interop failures; null disables logging.</param>
    /// <param name="assets">
    /// The component's <see cref="ComponentBase"/> Assets, to import the fingerprinted copy
    /// of the module (see <see cref="WaxModulePaths.Resolve"/>); null imports the plain path.
    /// </param>
    public WaxJsModule(IJSRuntime jsRuntime, string modulePath, ILogger? logger = null, ResourceAssetCollection? assets = null)
    {
        ArgumentNullException.ThrowIfNull(jsRuntime);
        ArgumentException.ThrowIfNullOrWhiteSpace(modulePath);

        _jsRuntime = jsRuntime;
        _modulePath = WaxModulePaths.Resolve(assets, modulePath);
        _logger = logger;
    }

    /// <summary>Starts the import or joins the one another component started; a failed import is retried.</summary>
    private static Task<IJSObjectReference> ImportAsync(IJSRuntime jsRuntime, string modulePath)
    {
        var modules = Modules.GetOrCreateValue(jsRuntime);
        lock (modules)
        {
            if (!modules.TryGetValue(modulePath, out var module) || module.IsFaulted || module.IsCanceled)
            {
                modules[modulePath] = module = StartAsync();
            }

            return module;
        }

        // Async, so that an exception thrown right away (prerendering) ends up in the task too.
        async Task<IJSObjectReference> StartAsync() =>
#pragma warning disable BL0016 // LoadModuleAsync, the only caller, handles the failures.
            await jsRuntime.InvokeAsync<IJSObjectReference>("import", modulePath);
#pragma warning restore BL0016
    }

    /// <summary>
    /// Only imports the module, for scripts that find their elements by attribute. Unlike calling an
    /// export, it costs nothing once any component on the page has done it.
    /// </summary>
    public Task LoadAsync() => LoadModuleAsync();

    /// <summary>Invokes a module export; returns <c>default</c> when the call cannot run.</summary>
    public async Task<T?> InvokeAsync<T>(string identifier, params object?[] args)
    {
        var (_, value) = await TryInvokeAsync<T>(identifier, args);
        return value;
    }

    /// <summary>
    /// Invokes a module export and reports whether it actually ran, for callers that must
    /// only commit state once the browser side succeeded.
    /// </summary>
    public async Task<(bool Succeeded, T? Value)> TryInvokeAsync<T>(string identifier, params object?[] args)
    {
        if (_unavailable)
        {
            return (false, default);
        }

        try
        {
            var module = await LoadModuleAsync();
            return module is null
                ? (false, default)
                : (true, await module.InvokeAsync<T>(identifier, args));
        }
        catch (JSException ex)
        {
            if (_logger is not null) LogCallFailed(_logger, identifier, _modulePath, ex);
            return (false, default);
        }
        catch (JSDisconnectedException)
        {
            _unavailable = true;
            return (false, default);
        }
        catch (ObjectDisposedException)
        {
            _unavailable = true;
            return (false, default);
        }
        catch (InvalidOperationException)
        {
            // Prerendering: JS interop isn't usable *yet*, so don't give up on later calls
            // (a scoped service can outlive the prerender pass).
            return (false, default);
        }
        catch (OperationCanceledException)
        {
            // A timed-out or cancelled call says nothing about later ones; keep the module.
            if (_logger is not null) LogCallCancelled(_logger, identifier, _modulePath);
            return (false, default);
        }
    }

    /// <summary>Invokes a module export without caring about its result.</summary>
    public Task InvokeVoidAsync(string identifier, params object?[] args) =>
        InvokeAsync<object?>(identifier, args);

    private async Task<IJSObjectReference?> LoadModuleAsync()
    {
        try
        {
            return await ImportAsync(_jsRuntime, _modulePath);
        }
        catch (JSException ex)
        {
            if (_logger is not null) LogImportFailed(_logger, _modulePath, ex);
            _unavailable = true;
            return null;
        }
        catch (JSDisconnectedException)
        {
            _unavailable = true;
            return null;
        }
        catch (ObjectDisposedException)
        {
            _unavailable = true;
            return null;
        }
        catch (InvalidOperationException)
        {
            // Prerendering: a later call imports again.
            return null;
        }
        catch (OperationCanceledException)
        {
            return null;
        }
    }

    [LoggerMessage(EventId = 1, Level = LogLevel.Warning,
        Message = "WaxUI could not load the JS module '{ModulePath}'; the features that depend on it are disabled for this component.")]
    private static partial void LogImportFailed(ILogger logger, string modulePath, Exception exception);

    [LoggerMessage(EventId = 2, Level = LogLevel.Warning,
        Message = "WaxUI JS call '{Identifier}' in '{ModulePath}' failed.")]
    private static partial void LogCallFailed(ILogger logger, string identifier, string modulePath, Exception exception);

    [LoggerMessage(EventId = 3, Level = LogLevel.Debug,
        Message = "WaxUI JS call '{Identifier}' in '{ModulePath}' was cancelled or timed out.")]
    private static partial void LogCallCancelled(ILogger logger, string identifier, string modulePath);
}
