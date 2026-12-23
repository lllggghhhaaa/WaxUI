namespace WaxUI.Upload;

/// <summary>A file whose bytes have all been sent.</summary>
/// <param name="File">The file.</param>
/// <param name="Parts">The parts in order, for finishing a multipart upload; empty for a single request.</param>
/// <param name="ResponseBody">First 4 KB of the server's response; empty for a multipart upload.</param>
public sealed record WaxUploadResult(WaxUploadFile File, IReadOnlyList<WaxUploadedPart> Parts, string ResponseBody);

/// <param name="Number">Part number, starting at 1.</param>
/// <param name="ETag">The response's ETag header. Another origin must expose it (Access-Control-Expose-Headers); null otherwise.</param>
public sealed record WaxUploadedPart(int Number, string? ETag);
