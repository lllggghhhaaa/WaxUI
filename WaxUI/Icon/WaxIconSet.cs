namespace WaxUI;

/// <summary>Icons an app added with <see cref="ServiceCollectionExtensions.AddWaxIcons"/>.</summary>
internal sealed record WaxIconSet(IReadOnlyDictionary<string, string> Icons);
