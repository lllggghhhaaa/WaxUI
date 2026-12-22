using Microsoft.AspNetCore.Components;
using WaxUI.Button;

namespace WaxUI.Dialog;

/// <summary>Input of <see cref="IWaxDialogService.ConfirmAsync(WaxConfirmRequest)"/>.</summary>
public sealed record WaxConfirmRequest
{
    /// <summary>Dialog heading.</summary>
    public required string Title { get; init; }

    /// <summary>Supporting text explaining what will happen.</summary>
    public string? Description { get; init; }

    /// <summary>Replaces the plain description paragraph with rich content.</summary>
    public RenderFragment? DescriptionContent { get; init; }

    /// <summary>Label of the confirm button.</summary>
    public string? ConfirmText { get; init; }

    /// <summary>Label of the cancel button.</summary>
    public string? CancelText { get; init; }

    /// <summary>Shorthand for a filled destructive confirm button.</summary>
    public bool Danger { get; init; }

    /// <summary>Extra CSS classes for the dialog card.</summary>
    public string Class { get; init; } = string.Empty;

    /// <summary>Dismisses the dialog when the backdrop is clicked.</summary>
    public bool CloseOnBackdrop { get; init; } = true;

    /// <summary>Dismisses the dialog when Escape is pressed.</summary>
    public bool CloseOnEscape { get; init; } = true;
}
