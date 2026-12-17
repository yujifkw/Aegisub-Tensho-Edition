using System.Text.Json;
using System.Text.Json.Serialization;

namespace TenshoEdition.Companion;

/// <summary>Configurações em %APPDATA%\TenshoEdition\settings.json.</summary>
public sealed class AppSettings
{
    /// <summary>Caminho do StyleOptions.xml do usuário (tem prioridade).</summary>
    public string? StyleOptions { get; set; }

    /// <summary>Caminho do YTSubConverter.exe: se não houver StyleOptions, usa o que está ao lado dele.</summary>
    public string? YtscExe { get; set; }

    public string View { get; set; } = "desktop";
    public string Viewer { get; set; } = "off";
    public bool Controls { get; set; }

    /// <summary>Velocidade de reprodução do preview (0,25 a 2).</summary>
    public double Speed { get; set; } = 1;

    /// <summary>Repetir a legenda sob o cursor.</summary>
    public bool Loop { get; set; }

    /// <summary>Endereço do latest.json (padrão: o da release no GitHub; aceita file:/// ou localhost para teste).</summary>
    public string? UpdateManifestUrl { get; set; }

    /// <summary>Checa atualizações ao abrir, no máximo uma vez a cada 24 h.</summary>
    public bool AutoCheckUpdates { get; set; } = true;

    public DateTime? LastUpdateCheck { get; set; }

    /// <summary>Versão cujo aviso o usuário dispensou com "Depois".</summary>
    public string? DismissedUpdate { get; set; }

    public int? WindowX { get; set; }
    public int? WindowY { get; set; }
    public int? WindowWidth { get; set; }
    public int? WindowHeight { get; set; }
    public bool Maximized { get; set; }

    private static readonly JsonSerializerOptions Json = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        WriteIndented = true,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    };

    /// <summary>Caminho efetivo do StyleOptions.xml, ou null (só os padrões embutidos).</summary>
    public string? ResolveStyleOptions()
    {
        if (!string.IsNullOrWhiteSpace(StyleOptions)) return StyleOptions;
        if (!string.IsNullOrWhiteSpace(YtscExe))
        {
            string? dir = Path.GetDirectoryName(YtscExe);
            if (dir != null) return Path.Combine(dir, "StyleOptions.xml");
        }
        return null;
    }

    /// <summary>StyleOptions.xml que o Exportar YTT grava quando o usuário não configurou nenhum (o preview passa a usá-lo também).</summary>
    public static string DefaultStyleOptionsFile => Path.Combine(AppPaths.Root, "StyleOptions.xml");

    /// <summary>
    /// Arquivo de opções que preview e exportação devem ler: o configurado ou, na falta dele, o que o Exportar YTT criou.
    /// Assim o preview mostra o mesmo que o .ytt exportado (mesmas opções por estilo).
    /// </summary>
    public string? ResolveEffectiveStyleOptions()
    {
        var configured = ResolveStyleOptions();
        if (configured != null) return configured;
        return File.Exists(DefaultStyleOptionsFile) ? DefaultStyleOptionsFile : null;
    }

    public static AppSettings Load(string? path = null)
    {
        try
        {
            path ??= AppPaths.SettingsFile;
            if (File.Exists(path))
                return JsonSerializer.Deserialize<AppSettings>(File.ReadAllText(path), Json) ?? new AppSettings();
        }
        catch { /* arquivo corrompido: volta ao padrão */ }
        return new AppSettings();
    }

    public void Save(string? path = null)
    {
        try
        {
            path ??= AppPaths.SettingsFile;
            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            File.WriteAllText(path, JsonSerializer.Serialize(this, Json));
        }
        catch { /* sem permissão de escrita: ignora */ }
    }
}
