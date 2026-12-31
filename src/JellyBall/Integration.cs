using System.Reflection;
using System.Runtime.Loader;
using System.Text.Json;
using System.Text.RegularExpressions;
using MediaBrowser.Controller;
using MediaBrowser.Controller.Plugins;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace JellyBall;

public sealed class ServiceRegistrator : IPluginServiceRegistrator
{
    public void RegisterServices(IServiceCollection services, IServerApplicationHost applicationHost)
    {
        services.AddHostedService<Integration>();
        services.AddSingleton<Worlds>();
        services.AddHostedService(sp => sp.GetRequiredService<Worlds>());
    }
}

public sealed class Integration(ILogger<Integration> logger) : IHostedService
{
    // File Transformation runs only the exact pipeline when another plugin uses it.
    internal const string IndexFile = "index.html";
    private Type? _interface;

    public Task StartAsync(CancellationToken cancellationToken)
    {
        try
        {
            _interface = AssemblyLoadContext.All.SelectMany(x => x.Assemblies)
                .Select(x => x.GetType("Jellyfin.Plugin.FileTransformation.PluginInterface"))
                .FirstOrDefault(x => x != null);
            var register = _interface?.GetMethod("RegisterTransformation");
            if (register == null)
            {
                logger.LogError("MediaSphere: File Transformation 3.x fehlt. Webintegration wurde nicht aktiviert.");
                return Task.CompletedTask;
            }

            var json = JsonSerializer.Serialize(new
            {
                id = Plugin.PluginId,
                fileNamePattern = IndexFile,
                callbackAssembly = typeof(Integration).Assembly.FullName,
                callbackClass = typeof(Integration).FullName,
                callbackMethod = nameof(Transform)
            });
            // Use FT's own JObject type across plugin assembly load contexts.
            var payloadType = register.GetParameters()[0].ParameterType;
            var payload = payloadType.GetMethod("Parse", [typeof(string)])!.Invoke(null, [json]);
            register.Invoke(null, [payload]);
            logger.LogInformation("MediaSphere: Webintegration registriert (Version {Version}).", AssetController.Version);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "MediaSphere: File-Transformation-Registrierung fehlgeschlagen.");
        }
        return Task.CompletedTask;
    }

    public Task StopAsync(CancellationToken cancellationToken)
    {
        try { _interface?.GetMethod("RemoveTransformation")?.Invoke(null, [Plugin.PluginId]); }
        catch (Exception ex) { logger.LogDebug(ex, "MediaSphere: Transformation beim Beenden nicht entfernt."); }
        return Task.CompletedTask;
    }

    public static string Transform(Dictionary<string, string> payload)
    {
        var html = payload.GetValueOrDefault("contents", "");
        if (html.Contains("id=\"jellyball-loader\"", StringComparison.Ordinal)) return html;
        var injection = $"<link rel=\"stylesheet\" href=\"../JellyBall/style.css?v={AssetController.Version}\">"
            + $"<script id=\"jellyball-loader\" src=\"../JellyBall/client.js?v={AssetController.Version}\"></script>";
        // Run before deferred Jellyfin bundles, so the optional original-card adapter can attach.
        return Regex.Replace(html, "</head\\s*>", _ => injection + "</head>", RegexOptions.IgnoreCase);
    }
}
