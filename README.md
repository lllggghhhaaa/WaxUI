# WaxUI

A UI component library for Blazor, styled with Khamsin utility CSS and light/dark mode support.

- NuGet: [https://www.nuget.org/packages/WaxUI](https://www.nuget.org/packages/WaxUI)
- Source: [https://github.com/lllggghhhaaa/WaxUI](https://github.com/lllggghhhaaa/WaxUI)
- License: Apache-2.0
- Target: .NET 11.0

Components: Accordion, Alert, Avatar, Badge, Breadcrumb, Button, Card, Chart, Checkbox, Chip, Channel Button, Color Picker, Data Table, Date Picker, Dialog, Drop Overlay, Dropzone, Empty State, Fab, Icon, Icon Button, Navigation (Sidebar, Server Button), Popover, Progress, QR Code, Radio, Reaction Chip, Section Heading, Select, Setting Row, Slider, Spoiler, Switch, Tabs, Text Area, Text Field, Tooltip, Upload Queue.

## Install

```bash
dotnet add package WaxUI
```

## Setup

Register the services in `Program.cs`:

```csharp
builder.Services.AddWaxUI();
```

Add Khamsin to projects that write utility classes, then link the generated stylesheet and theme
support in `App.razor`:

```bash
dotnet add package Khamsin --version 0.6.0
```

```razor
<link rel="stylesheet" href="khamsin.css" />
<ThemePreloader />

@* At the end of <body>, so Google Fonts do not hold up the first paint. *@
<FontMap />
```

`khamsin.css` contains the theme, Khamsin's preflight, WaxUI's base styles and only the
utilities the app renders. Blazor Server apps can serve it from an endpoint instead with
`app.MapKhamsinCss()`, but only the static asset is compressed.

## Usage

```razor
<WaxButton Variant="WaxButtonVariant.Filled" OnClick="OnClick">
    <ChildContent>Click me</ChildContent>
</WaxButton>

<WaxBadge Color="WaxColor.Primary">New</WaxBadge>

<WaxSwitch Label="Dark mode" />

<!-- Solid color picker; WaxGradientColorPicker renders CSS gradients
     (linear/radial/conic) with multiple draggable stops -->
<WaxColorPicker @bind-Value="_color" ShowCopy="true" />
<WaxColorPicker />
<WaxGradientColorPicker DefaultValue="linear-gradient(90deg, #3B82F6 0%, #8B5CF6 100%)" />
```

```csharp
private void OnClick() { }
private string _color = "#3B82F6";
```

### Icons

`LucideIcon` draws any [Lucide](https://lucide.dev/icons) icon by name, and every `Icon` parameter takes the
same names. The `LucideIcons` constants have them checked at compile time:

```razor
<LucideIcon Name="trash" Size="16" />
<LucideIcon Name="@LucideIcons.ShieldCheck" Title="Verified" />
```

Add your own icons, such as brand logos, with the content of a 24 by 24 `svg` element:

```csharp
builder.Services.AddWaxIcons(new Dictionary<string, string>
{
    ["bean-outline"] = "<ellipse cx=\"12\" cy=\"12\" rx=\"6\" ry=\"9\"/>",
});
```

The icons are included in WaxUI under Lucide's license (see `THIRD-PARTY-NOTICES.txt`). To update them, run
`npm run icons:generate --workspace WaxUI -- <lucide version, or latest>` (Node 22.18 or later). It lists the icons
that were added, redrawn, renamed or removed; renamed and removed ones lose their constant, which breaks apps that
use it. `npm run icons:check --workspace WaxUI` fails when the committed files don't match their Lucide version.

#### Upgrading from 1.x

WaxUI no longer depends on LucideBlazor. Remove `@using LucideBlazor`; `<LucideIcon>` now comes from
`@using WaxUI`. Replace typed icons such as `<HomeIcon />` with `<LucideIcon Name="@LucideIcons.House" />`.
`StrokeLineCap` and `StrokeLineJoin` are gone; pass `stroke-linecap` or `stroke-linejoin` instead.

Also changed:

- An input chip is now a `span` with two buttons. Extra attributes go to its label button, `Class` and `Style` to the `span`.
- `aria-*` attributes on Switch, Checkbox and Slider now go to the control instead of the wrapper.
- Setting Row has the `switch` role instead of `button`, which matters for tests that look it up by role.
- QR codes are dark on light in the dark theme too. Change `--qr-foreground` and `--qr-background` to restyle them.

### Custom colors

Components that accept a `WaxColor` (Badge, Progress Bar, Slider) also accept custom theme tokens and explicit CSS colors:

```razor
@code {
    // Resolved as var(--brand); define --brand in your theme.
    private static readonly WaxColor Brand = new("brand");
    // Any CSS color value works.
    private static readonly WaxColor BrandHex = WaxColor.Custom("#7B5EA7");
}

<WaxBadge Color="Brand">Brand</WaxBadge>
<WaxBadge Color="BrandHex">Custom hex</WaxBadge>
```

Filled custom tokens use `--{token}-foreground` when defined; otherwise white is used for the text.

## Theming

Inject `IThemeService` to change the theme at runtime:

```razor
@inject IThemeService Theme

<button @onclick="() => Theme.ToggleDarkLightAsync()">Toggle theme</button>
```

Modes: `ThemeMode.System`, `ThemeMode.Light`, `ThemeMode.Dark`.

### Motion

Components share one motion vocabulary: durations on Khamsin's `duration-150/200/300` scale, the named `ease-emphasized` / `ease-emphasized-accelerate` curves from khamsin.json, overlay entrances/exits, and central `prefers-reduced-motion` support (defined once in the library's app.css). Custom animation keyframes can be added to your own `khamsin.json` `animations` block the same way WaxUI defines `caret-blink` and `wax-indeterminate`.

## Runtime services

`AddWaxUI()` registers scoped services for UI that lives outside the component that
opens it. The overlay services need their outlet rendered once in the interactive
layout; `ThemePreloader` belongs in the document head.

| Service | Host | Purpose |
| --- | --- | --- |
| `IThemeService` | `ThemePreloader` | Read/toggle the current light/dark/system theme. |
| `IWaxDialogService` | `WaxDialogOutlet` | Await typed dialog, confirm and prompt results. |
| `IWaxAlertService` | `WaxAlertOutlet` | Transient or persistent stacked alerts/toasts. |
| `IWaxPopoverService` | `WaxPopoverOutlet` | Anchored popovers opened from code or a selector. |
| `IWaxMenuService` | `WaxMenuOutlet` | Context menus that complete with the selected row. |

```razor
<WaxDialogOutlet @rendermode="InteractiveServer" />
<WaxAlertOutlet @rendermode="InteractiveServer" />
<WaxPopoverOutlet @rendermode="InteractiveServer" />
<WaxMenuOutlet @rendermode="InteractiveServer" />
```

```csharp
@inject IWaxAlertService Alerts

Alerts.Success("Your changes have been saved.");
Alerts.Error("The upload failed. Please try again.");
```

```csharp
@inject IWaxPopoverService Popovers

private ElementReference _anchor;

private Task OpenAsync() => Popovers.ShowAsync(
    _anchor,
    @<div class="w-64 p-3">Anchored content</div>,
    new WaxPopoverOptions { ShowArrow = true });
```

```csharp
@inject IWaxMenuService Menus

private async Task OpenMenuAsync(MouseEventArgs e)
{
    var index = await Menus.ShowAsync(new WaxMenuOptions
    {
        HeaderLabel = "design-team",
        HeaderKind = "channel",
        Items = [new("Copy link", "link"), new("Delete", "trash", danger: true)],
    }, e);

    // index: selected row, or null when dismissed
}
```
