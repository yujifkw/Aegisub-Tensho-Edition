using System.Text.Json;
using System.Text.Json.Nodes;

namespace TenshoEdition.Companion.Update;

/// <summary>Um pacote baixável (instalador completo ou zip de scripts).</summary>
public sealed record PackageInfo(string Url, string Sha256, long Size, AppVersion? Version);

/// <summary>latest.json publicado em cada release.</summary>
public sealed class UpdateManifest
{
    public AppVersion Version { get; init; } = null!;
    public string? Date { get; init; }
    public string? NotesPt { get; init; }
    public string? NotesEn { get; init; }
    public AppVersion? MinAuto { get; init; }
    public PackageInfo? Setup { get; init; }
    public PackageInfo? Scripts { get; init; }

    /// <summary>Lê o manifesto. Em caso de erro devolve null e a descrição em <paramref name="error"/>.</summary>
    public static UpdateManifest? Parse(string? json, out string? error)
    {
        error = null;
        if (string.IsNullOrWhiteSpace(json)) { error = "manifesto vazio"; return null; }
        JsonNode? root;
        try { root = JsonNode.Parse(json); }
        catch (JsonException e) { error = "manifesto inválido: " + e.Message; return null; }
        if (root is not JsonObject o) { error = "manifesto inválido: não é um objeto JSON"; return null; }

        var version = AppVersion.TryParse(Str(o, "version"));
        if (version == null) { error = "manifesto sem 'version' válida"; return null; }

        PackageInfo? setup = null, scripts = null;
        if (o["packages"] is JsonObject pk)
        {
            if (pk["setup"] is JsonObject s) { setup = Package(s, out error); if (setup == null) return null; }
            if (pk["scripts"] is JsonObject c) { scripts = Package(c, out error); if (scripts == null) return null; }
        }

        return new UpdateManifest
        {
            Version = version,
            Date = Str(o, "date"),
            NotesPt = Str(o, "notes_pt"),
            NotesEn = Str(o, "notes_en"),
            MinAuto = AppVersion.TryParse(Str(o, "min_auto")),
            Setup = setup,
            Scripts = scripts,
        };
    }

    private static PackageInfo? Package(JsonObject p, out string? error)
    {
        error = null;
        string? url = Str(p, "url"), sha = Str(p, "sha256");
        if (string.IsNullOrWhiteSpace(url)) { error = "pacote sem 'url'"; return null; }
        if (string.IsNullOrWhiteSpace(sha) || sha.Length != 64 || !sha.All(char.IsAsciiHexDigit))
        {
            error = "pacote sem 'sha256' válido";
            return null;
        }
        long size = 0;
        if (p["size"] is JsonValue sv && sv.TryGetValue<long>(out long l) && l > 0) size = l;
        return new PackageInfo(url, sha.ToLowerInvariant(), size, AppVersion.TryParse(Str(p, "version")));
    }

    private static string? Str(JsonObject o, string key) =>
        o[key] is JsonValue v && v.TryGetValue<string>(out string? s) ? s : null;
}
