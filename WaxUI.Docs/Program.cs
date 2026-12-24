using WaxUI;
using WaxUI.Docs.Components;

using Khamsin;

var builder = WebApplication.CreateBuilder(args);

// Add services to the container.
builder.Services.AddRazorComponents()
    .AddInteractiveServerComponents();

// IHttpContextAccessor is injected in App.razor to SSR the <html> theme class
// from the wax-theme cookie (see ThemeCookie; without it, Blazor's enhanced
// navigation replays a classless <html> and the theme flashes on every change).
builder.Services.AddWaxUI();
builder.Services.AddWaxIcons(new Dictionary<string, string>
{
    ["bean-outline"] = "<ellipse cx=\"12\" cy=\"12\" rx=\"6\" ry=\"9\"/><path d=\"M12 3c-3 4 3 14 0 18\"/>",
});
builder.Services.AddSingleton<WaxUI.Docs.Services.DemoSources>();
builder.Services.AddHttpContextAccessor();

var app = builder.Build();

// Configure the HTTP request pipeline.
if (!app.Environment.IsDevelopment())
{
    app.UseExceptionHandler("/Error", createScopeForErrors: true);
    // The default HSTS value is 30 days. You may want to change this for production scenarios, see https://aka.ms/aspnetcore-hsts.
    app.UseHsts();
}

app.UseStatusCodePagesWithReExecute("/not-found", createScopeForStatusCodePages: true);
app.UseHttpsRedirection();

app.UseAntiforgery();

app.MapStaticAssets();
app.MapKhamsinCss();

// Target of the Upload Queue demos: reads the file and throws it away.
app.MapPut("/demo/upload", async (HttpRequest request, CancellationToken cancellationToken) =>
    {
        await request.Body.CopyToAsync(Stream.Null, cancellationToken);
        return Results.NoContent();
    })
    .WithMetadata(new Microsoft.AspNetCore.Mvc.RequestSizeLimitAttribute(25 * 1024 * 1024));

app.MapRazorComponents<App>()
    .AddInteractiveServerRenderMode();

app.Run();