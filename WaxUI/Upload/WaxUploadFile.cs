namespace WaxUI.Upload;

/// <summary>A file in a <see cref="WaxUploadQueue"/>. Its name, type and size come from the browser, so check them again on the server.</summary>
public sealed class WaxUploadFile
{
    internal WaxUploadFile(int id, string name, string contentType, long size)
    {
        Id = id;
        Name = name;
        ContentType = contentType;
        Size = size;
    }

    /// <summary>Number of the file within its queue.</summary>
    public int Id { get; }

    /// <summary>File name, without a path.</summary>
    public string Name { get; }

    /// <summary>MIME type; empty when the browser doesn't know it.</summary>
    public string ContentType { get; }

    /// <summary>Size in bytes.</summary>
    public long Size { get; }

    /// <summary>Where the file is in the queue.</summary>
    public WaxUploadStatus Status { get; internal set; }

    /// <summary>Bytes sent so far.</summary>
    public long BytesSent { get; internal set; }

    /// <summary>Why the file failed or was rejected.</summary>
    public string? Error { get; internal set; }

    internal List<WaxUploadedPart> Parts { get; } = [];

    /// <summary>Changes with every start, cancel and removal, so late callbacks of an older attempt are ignored.</summary>
    internal int Attempt { get; set; }

    internal int Percent => Status == WaxUploadStatus.Completed ? 100
        : Size == 0 ? 0
        : (int)(Math.Min(BytesSent, Size) * 100 / Size);
}
