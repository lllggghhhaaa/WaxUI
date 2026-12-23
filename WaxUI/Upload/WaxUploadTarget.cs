namespace WaxUI.Upload;

/// <summary>Where and how the browser sends a file, e.g. a signed URL. Everything in it is visible to the user.</summary>
public sealed record WaxUploadTarget
{
    /// <summary>URL that receives the whole file as the request body. Not used with PartUrls.</summary>
    public string? Url { get; init; }

    /// <summary>HTTP method.</summary>
    public string Method { get; init; } = "PUT";

    /// <summary>Request headers, e.g. Content-Type. On another origin they must be allowed by its CORS rules.</summary>
    public IReadOnlyDictionary<string, string>? Headers { get; init; }

    /// <summary>Sends cookies to another origin as well.</summary>
    public bool WithCredentials { get; init; }

    /// <summary>Splits the file into parts of this many bytes, each sent to its own entry in PartUrls.</summary>
    public long PartSize { get; init; }

    /// <summary>One URL per part, in order. Use <see cref="PartCount"/> for how many.</summary>
    public IReadOnlyList<string>? PartUrls { get; init; }

    /// <summary>Number of parts a file of this size is split into.</summary>
    public static int PartCount(long size, long partSize)
    {
        ArgumentOutOfRangeException.ThrowIfNegative(size);
        ArgumentOutOfRangeException.ThrowIfNegativeOrZero(partSize);
        return checked((int)Math.Max(1, (size + partSize - 1) / partSize));
    }
}
