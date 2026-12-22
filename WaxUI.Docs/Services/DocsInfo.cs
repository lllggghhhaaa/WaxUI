using System.Reflection;

namespace WaxUI.Docs.Services;

public static class DocsInfo
{
    /// <summary>The Khamsin version WaxUI is built against, e.g. "0.6.0".</summary>
    public static string KhamsinVersion { get; } = InformationalVersion(LoadKhamsin()) ?? "latest";

    private static Assembly? LoadKhamsin()
    {
        try
        {
            return Assembly.Load(new AssemblyName("Khamsin.Core"));
        }
        catch
        {
            return null;
        }
    }

    private static string? InformationalVersion(Assembly? assembly) =>
        assembly?.GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion.Split('+')[0]
        ?? assembly?.GetName().Version?.ToString(3);

    /// <summary>The referenced WaxUI version, e.g. "1.3.0" (without the source-revision suffix).</summary>
    public static string Version { get; } =
        (typeof(WaxComponent).Assembly.GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion
         ?? typeof(WaxComponent).Assembly.GetName().Version?.ToString(3)
         ?? "0.0.0").Split('+')[0];
}
