using MediaBrowser.Common.Plugins;

namespace JellyBall;

public sealed class Plugin : BasePlugin
{
    public Plugin()
    {
        var assembly = typeof(Plugin).Assembly;
        SetAttributes(assembly.Location, Path.GetDirectoryName(assembly.Location)!, assembly.GetName().Version!);
    }

    public static readonly Guid PluginId = new("974ff6f5-d173-4bf3-a33b-8a425c226ef1");
    public override Guid Id => PluginId;
    public override string Name => "MediaSphere";
    public override string Description => "Filme und Staffeln auf einem flüssig beweglichen, thematischen Entdeckungsraster.";
}
