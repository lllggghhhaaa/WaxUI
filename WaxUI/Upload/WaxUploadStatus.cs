namespace WaxUI.Upload;

public enum WaxUploadStatus
{
    /// <summary>Waiting for a free slot, or for StartAsync when AutoStart is off.</summary>
    Queued,
    /// <summary>Being prepared, sent or completed.</summary>
    Uploading,
    Completed,
    Failed,
    Cancelled,
    /// <summary>Refused by the Accept or MaxSize check; never uploaded.</summary>
    Rejected
}
