using Microsoft.AspNetCore.Components;
using Microsoft.Extensions.Logging;
using Microsoft.JSInterop;

namespace WaxUI.Services;

/// <summary>
/// Lazy ES-module bridge shared by WaxUI's runtime features. The module is imported on
/// first use and reused afterwards; every call degrades to <c>default</c> when JS is
/// unavailable (prerendering, a disconnected circuit or a failing module call) so
/// components never have to wrap interop in their own guards.
/// <para>
/// Failures that point at a real problem (the module failing to load, or a JS error
/// thrown by an export) are logged as warnings under the "WaxUI.Interop" category;
/// expected conditions (prerendering, disconnected circuits) are not.
/// </para>
/// </summary>
internal sealed partial class WaxJsModule : IAsyncDisposable
{
    /// <summary>Logger category used for interop diagnostics.</summary>
    public const string LoggerCategory = "WaxUI.Interop";

    private readonly IJSRuntime _jsRuntime;
    private readonly Lock _gate = new();
    private Task<IJSObjectReference?>? _module;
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

    /// <summary>Starts (once) or joins the module import; a transient failure clears it for a retry.</summary>
    private Task<IJSObjectReference?> GetModuleAsync()
    {
        lock (_gate)
        {
            return _module ??= LoadModuleAsync();
        }
    }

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
            var module = await GetModuleAsync();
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

    public async ValueTask DisposeAsync()
    {
        Task<IJSObjectReference?>? loading;
        lock (_gate)
        {
            loading = _module;
            _module = null;
        }

        if (loading is null)
        {
            return;
        }

        try
        {
            var module = await loading;
            if (module is not null)
            {
                await module.DisposeAsync();
            }
        }
        catch (JSDisconnectedException)
        {
        }
        catch (JSException)
        {
        }
        catch (ObjectDisposedException)
        {
        }
        catch (InvalidOperationException)
        {
        }
        catch (OperationCanceledException)
        {
        }
    }

    private async Task<IJSObjectReference?> LoadModuleAsync()
    {
        var modulePath = _modulePath;
        try
        {
#pragma warning disable BL0016 // Import failures are relayed through the guarded public boundaries that use this helper.
            return await _jsRuntime.InvokeAsync<IJSObjectReference>("import", modulePath);
#pragma warning restore BL0016
        }
        catch (JSException ex)
        {
            if (_logger is not null) LogImportFailed(_logger, modulePath, ex);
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
            // Prerendering: allow a later call to import again.
            ResetLoad();
            return null;
        }
        catch (OperationCanceledException)
        {
            ResetLoad();
            return null;
        }
    }

    private void ResetLoad()
    {
        lock (_gate)
        {
            _module = null;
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
