using System.Text;
using System.Text.Json.Nodes;

namespace TenshoEdition.Companion.Update;

/// <summary>Instalação do Edition: {app}\tensho-edition.json (version, scripts_version).</summary>
public sealed class InstallInfo
{
    public const string MarkerName = "tensho-edition.json";

    public string AppRoot { get; }
    public AppVersion Version { get; }
    public AppVersion ScriptsVersion { get; private set; }

    private InstallInfo(string root, AppVersion v, AppVersion sv) { AppRoot = root; Version = v; ScriptsVersion = sv; }

    public string MarkerPath => Path.Combine(AppRoot, MarkerName);

    /// <summary>O companion fica em {app}\tensho\companion\: sobe duas pastas e confirma o marcador. Null fora de uma instalação.</summary>
    public static InstallInfo? Detect(string baseDir)
    {
        try
        {
            var dir = new DirectoryInfo(Path.GetFullPath(baseDir).TrimEnd('\\', '/'));
            var root = dir.Parent?.Parent;
            if (root == null) return null;
            return Load(root.FullName);
        }
        catch { return null; }
    }

    public static InstallInfo? Load(string appRoot)
    {
        string marker = Path.Combine(appRoot, MarkerName);
        if (!File.Exists(marker)) return null;
        try
        {
            if (JsonNode.Parse(File.ReadAllText(marker)) is not JsonObject o) return null;
            var v = AppVersion.TryParse(o["version"]?.GetValue<string>());
            if (v == null) return null;
            var sv = AppVersion.TryParse(o["scripts_version"]?.GetValue<string>()) ?? v;
            return new InstallInfo(appRoot, v, sv);
        }
        catch { return null; }
    }

    /// <summary>Reescreve só scripts_version, preservando o resto do marcador.</summary>
    public void SaveScriptsVersion(AppVersion newVersion)
    {
        var o = JsonNode.Parse(File.ReadAllText(MarkerPath)) as JsonObject ?? new JsonObject();
        o["scripts_version"] = newVersion.Text;
        File.WriteAllText(MarkerPath, o.ToJsonString(new System.Text.Json.JsonSerializerOptions { WriteIndented = true }) + "\n",
            new UTF8Encoding(false));
        ScriptsVersion = newVersion;
    }
}
