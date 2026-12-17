namespace TenshoEdition.Companion;

/// <summary>Pastas usadas pelo companion e pelo Lua (a pasta de troca precisa bater com o .lua).</summary>
public static class AppPaths
{
    /// <summary>%APPDATA%\TenshoEdition</summary>
    public static string Root => TestRoot ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "TenshoEdition");

    /// <summary>TENSHO_SETTINGS_DIR (testes): move settings.json, a pasta de troca e a pasta local para outro lugar.</summary>
    public static string? TestRoot
    {
        get
        {
            string? e = Environment.GetEnvironmentVariable("TENSHO_SETTINGS_DIR");
            return string.IsNullOrWhiteSpace(e) ? null : e;
        }
    }

    /// <summary>%APPDATA%\TenshoEdition\preview: onde o Lua deixa live.ass e command.json.</summary>
    public static string Exchange => Path.Combine(Root, "preview");

    public static string SettingsFile => Path.Combine(Root, "settings.json");

    /// <summary>%LOCALAPPDATA%\TenshoEdition</summary>
    public static string Local => TestRoot != null ? Path.Combine(TestRoot, "local")
        : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "TenshoEdition");

    public static string ProxyDir => Path.Combine(Local, "proxy");

    /// <summary>%LOCALAPPDATA%\TenshoEdition\proxies: cópias de trabalho em 1080p (comando "Criar cópia em 1080p").</summary>
    public static string CopyDir => Path.Combine(Local, "proxies");
    public static string WebViewData => Path.Combine(Local, "webview");

    /// <summary>Pasta com o build da página (renderer/dist-app copiado para app\ ao lado do exe).</summary>
    public static string? FindAppFolder()
    {
        string? env = Environment.GetEnvironmentVariable("TENSHO_APP_DIR");
        if (!string.IsNullOrEmpty(env) && File.Exists(Path.Combine(env, "index.html"))) return env;

        string beside = Path.Combine(AppContext.BaseDirectory, "app");
        if (File.Exists(Path.Combine(beside, "index.html"))) return beside;

        // desenvolvimento: sobe até achar renderer\dist-app
        for (var dir = new DirectoryInfo(AppContext.BaseDirectory); dir != null; dir = dir.Parent)
        {
            string candidate = Path.Combine(dir.FullName, "renderer", "dist-app");
            if (File.Exists(Path.Combine(candidate, "index.html"))) return candidate;
        }
        return null;
    }
}
