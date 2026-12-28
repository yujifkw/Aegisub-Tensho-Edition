using System.Diagnostics;
using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using TenshoEdition.Companion.Update;

namespace TenshoEdition.Companion.Service;

/// <summary>
/// O botão "Atualizar" da barra do Aegisub. Três passos, uma linha JSON por resposta no stdout:
/// <list type="bullet">
/// <item><c>--update-check [--lang pt|en]</c>: <c>{"kind":"none|full|scripts|manual","version":"...","notes":"..."}</c>.
/// Respeita <c>autoCheckUpdates</c>; não grava nada nas configurações.</item>
/// <item><c>--update-download [--lang pt|en]</c>: <c>{"progress":0.4}</c>… e no fim <c>{"setup":"arquivo","sha256":"..."}</c>, ou
/// <c>{"applied":"versão"}</c> quando só os scripts mudaram (já copiados), ou <c>{"error":"..."}</c>.</item>
/// <item><c>--update-install arquivo --sha256 hex --wait-pid n [--open legenda.ass]</c>: espera o Aegisub fechar, confere o
/// arquivo e roda o instalador, que reabre o Aegisub no fim. Se algo falhar, avisa e reabre o Aegisub.</item>
/// </list>
/// </summary>
public static class UpdateMode
{
    public static bool Handles(string[] args) =>
        args.Contains("--update-check") || args.Contains("--update-download") || args.Contains("--update-install");

    private static string? Opt(string[] args, string name)
    {
        int i = Array.IndexOf(args, name);
        return i >= 0 && i + 1 < args.Length ? args[i + 1] : null;
    }

    public static int Run(string[] args, Stream? output = null, InstallInfo? install = null)
    {
        bool pt = !string.Equals(Opt(args, "--lang"), "en", StringComparison.OrdinalIgnoreCase);
        install ??= InstallInfo.Detect(AppContext.BaseDirectory);
        if (args.Contains("--update-install")) return Install(args, install, pt);

        output ??= Console.OpenStandardOutput();
        using var cts = new CancellationTokenSource();
        var gate = new object();
        void Send(JsonObject o)
        {
            string line = o.ToJsonString(new JsonSerializerOptions { Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping });
            byte[] bytes = new UTF8Encoding(false).GetBytes(line + "\n");
            lock (gate)
            {
                try { output.Write(bytes, 0, bytes.Length); output.Flush(); }
                catch (Exception e) when (e is IOException or ObjectDisposedException) { cts.Cancel(); }   // o Aegisub fechou: para o download
            }
        }
        try
        {
            return (args.Contains("--update-check") ? CheckAsync(install, pt, Send, cts.Token) : DownloadAsync(install, Send, cts.Token)).GetAwaiter().GetResult();
        }
        catch (Exception e)
        {
            UpdateService.Log("botão de atualização: " + e.Message);
            Send(new JsonObject { ["error"] = e.Message });
            return 1;
        }
    }

    private static string ManifestUrl(AppSettings s) =>
        string.IsNullOrWhiteSpace(s.UpdateManifestUrl) ? UpdateService.DefaultManifestUrl : s.UpdateManifestUrl!;

    private static string KindName(UpdateKind k) => k switch
    {
        UpdateKind.Full => "full",
        UpdateKind.ScriptsOnly => "scripts",
        UpdateKind.Manual => "manual",
        _ => "none",
    };

    private static async Task<int> CheckAsync(InstallInfo? install, bool pt, Action<JsonObject> send, CancellationToken ct)
    {
        var settings = AppSettings.Load();
        if (install == null || !settings.AutoCheckUpdates)
        {
            send(new JsonObject { ["kind"] = "none" });
            return 0;
        }
        var r = await UpdateService.CheckAsync(install, ManifestUrl(settings), ct);
        var o = new JsonObject { ["kind"] = KindName(r.Decision.Kind) };
        if (r.Decision.NewVersion is { } v)
        {
            o["version"] = v.Text;
            o["notes"] = UpdateController.PickNotes(r.Manifest, pt) ?? "";
        }
        send(o);
        return 0;
    }

    private static async Task<int> DownloadAsync(InstallInfo? install, Action<JsonObject> send, CancellationToken ct)
    {
        if (install == null) throw new UpdateException("fora de uma instalação do Aegisub Tensho Edition");
        var r = await UpdateService.CheckAsync(install, ManifestUrl(AppSettings.Load()), ct);
        if (r.Decision.Kind is not (UpdateKind.Full or UpdateKind.ScriptsOnly)) throw new UpdateException("nenhuma atualização para instalar");
        bool full = r.Decision.Kind == UpdateKind.Full;
        var pkg = full ? r.Manifest.Setup! : r.Manifest.Scripts!;
        string file = await UpdateService.DownloadAsync(pkg, r.LocalOrigin, new Percent(p => send(new JsonObject { ["progress"] = p / 100.0 })), ct);
        if (full)
        {
            send(new JsonObject { ["setup"] = file, ["sha256"] = pkg.Sha256.Trim().ToLowerInvariant() });
            return 0;
        }
        string backup = UpdateService.ApplyScripts(install, file, r.Decision.NewVersion!);
        UpdateService.Log($"scripts atualizados para {r.Decision.NewVersion} pelo botão; backup em {backup}");
        send(new JsonObject { ["applied"] = r.Decision.NewVersion!.Text });
        return 0;
    }

    /// <summary>Progresso em porcentagem inteira, sem repetir e na ordem (Progress&lt;T&gt; chamaria fora de ordem, em outra thread).</summary>
    private sealed class Percent(Action<int> report) : IProgress<double>
    {
        private int _last = -1;
        public void Report(double value)
        {
            int p = (int)(value * 100);
            if (p == _last) return;
            _last = p;
            report(p);
        }
    }

    /// <summary>Só roda um arquivo da pasta de downloads das atualizações e com o SHA-256 que o manifesto pediu.</summary>
    internal static bool CanInstall(string? setup, string? sha256) =>
        !string.IsNullOrEmpty(setup) && !string.IsNullOrEmpty(sha256) &&
        UpdatePolicy.IsInside(setup, Path.Combine(AppPaths.Local, "updates")) && UpdatePolicy.VerifySha256(setup, sha256);

    internal static string SetupArguments(string appRoot, string? open) =>
        $"/SILENT /SUPPRESSMSGBOXES /NORESTART /DIR=\"{appRoot}\" /RELAUNCH=aegisub" + (string.IsNullOrEmpty(open) ? "" : $" /REOPEN=\"{open}\"");

    private static int Install(string[] args, InstallInfo? install, bool pt)
    {
        string? open = Opt(args, "--open");
        try
        {
            if (install == null) throw new UpdateException("fora de uma instalação do Aegisub Tensho Edition");
            if (int.TryParse(Opt(args, "--wait-pid"), NumberStyles.None, CultureInfo.InvariantCulture, out int pid))
            {
                try
                {
                    using var p = Process.GetProcessById(pid);
                    if (!p.WaitForExit(60_000)) throw new UpdateException(pt ? "o Aegisub não fechou a tempo" : "Aegisub did not close in time");
                }
                catch (ArgumentException) { /* já fechou */ }
            }
            if (UpdateService.RunningAegisubInside(install.AppRoot).Count > 0)
                throw new UpdateException(pt ? "ainda há outra janela do Aegisub Tensho Edition aberta" : "another Aegisub Tensho Edition window is still open");
            string? setup = Opt(args, "--update-install");
            if (!CanInstall(setup, Opt(args, "--sha256")))
                throw new UpdateException(pt ? "o arquivo baixado não confere" : "the downloaded file does not match");
            using var s = Process.Start(new ProcessStartInfo(setup!, SetupArguments(install.AppRoot, open)) { UseShellExecute = false });
            UpdateService.Log($"instalador iniciado pelo botão (PID {s?.Id}): {setup}");
            return 0;
        }
        catch (Exception e)
        {
            UpdateService.Log("instalação pelo botão falhou: " + e.Message);
            MessageBox.Show((pt ? "A atualização não foi instalada: " : "The update was not installed: ") + e.Message,
                "Aegisub Tensho Edition", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            Reopen(install, open);
            return 1;
        }
    }

    private static void Reopen(InstallInfo? install, string? open)
    {
        if (install == null || UpdateService.RunningAegisubInside(install.AppRoot).Count > 0) return;
        try
        {
            var psi = new ProcessStartInfo(Path.Combine(install.AppRoot, "aegisub.exe")) { UseShellExecute = false };
            if (!string.IsNullOrEmpty(open)) psi.ArgumentList.Add(open);
            Process.Start(psi)?.Dispose();
        }
        catch (Exception e) { UpdateService.Log("não foi possível reabrir o Aegisub: " + e.Message); }
    }
}
