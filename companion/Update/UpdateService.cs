using System.Diagnostics;
using System.IO.Compression;
using System.Net;
using System.Net.Http;
using System.Text;

namespace TenshoEdition.Companion.Update;

public sealed class UpdateException : Exception
{
    public UpdateException(string message) : base(message) { }
}

/// <summary>Resultado de uma checagem.</summary>
public sealed record CheckResult(UpdateManifest Manifest, UpdateDecision Decision, bool LocalOrigin);

/// <summary>Consulta o manifesto, baixa e confere pacotes e aplica a atualização. Nunca instala sem ser chamado pelo usuário.</summary>
public sealed class UpdateService
{
    public const string DefaultManifestUrl = "https://github.com/yujifkw/Aegisub-Tensho-Edition/releases/latest/download/latest.json";
    private const int MaxRedirects = 5;

    private static readonly HttpClient Http = CreateClient();

    private static HttpClient CreateClient()
    {
        var c = new HttpClient(new HttpClientHandler { AllowAutoRedirect = false }) { Timeout = Timeout.InfiniteTimeSpan };
        c.DefaultRequestHeaders.UserAgent.ParseAdd("TenshoEdition-Updater/1.0");
        return c;
    }

    public static void Log(string line)
    {
        try
        {
            string f = Path.Combine(AppPaths.Local, "update.log");
            Directory.CreateDirectory(AppPaths.Local);
            if (File.Exists(f) && new FileInfo(f).Length > 200_000) File.Delete(f);
            File.AppendAllText(f, $"{DateTime.Now:yyyy-MM-dd HH:mm:ss} {line}\n", new UTF8Encoding(false));
        }
        catch { }
    }

    // ---------- checagem ----------
    public static async Task<CheckResult> CheckAsync(InstallInfo install, string manifestUrl, CancellationToken ct)
    {
        if (!Uri.TryCreate(manifestUrl, UriKind.Absolute, out var uri) || !UpdatePolicy.IsAllowed(uri, allowLocal: true))
            throw new UpdateException($"Endereço do manifesto não permitido: {manifestUrl}");
        bool local = UpdatePolicy.IsLocal(uri);

        string json;
        using (var cts = CancellationTokenSource.CreateLinkedTokenSource(ct))
        {
            cts.CancelAfter(TimeSpan.FromSeconds(30));
            try
            {
                json = uri.IsFile
                    ? await File.ReadAllTextAsync(uri.LocalPath, cts.Token)
                    : await FetchTextAsync(uri, local, cts.Token);
            }
            catch (OperationCanceledException) when (!ct.IsCancellationRequested)
            {
                throw new UpdateException("Tempo esgotado ao consultar atualizações.");
            }
        }
        var manifest = UpdateManifest.Parse(json, out string? err) ?? throw new UpdateException(err ?? "manifesto inválido");
        var decision = UpdateDecision.Decide(install.Version, install.ScriptsVersion, manifest);
        return new CheckResult(manifest, decision, local);
    }

    private static async Task<string> FetchTextAsync(Uri uri, bool allowLocal, CancellationToken ct)
    {
        using var resp = await SendFollowingAsync(uri, allowLocal, ct);
        return await resp.Content.ReadAsStringAsync(ct);
    }

    /// <summary>GET seguindo redirecionamentos à mão, só para destinos permitidos.</summary>
    private static async Task<HttpResponseMessage> SendFollowingAsync(Uri uri, bool allowLocal, CancellationToken ct)
    {
        for (int hop = 0; hop <= MaxRedirects; hop++)
        {
            if (!UpdatePolicy.IsAllowed(uri, allowLocal)) throw new UpdateException($"Destino não permitido: {uri.Host}");
            var resp = await Http.GetAsync(uri, HttpCompletionOption.ResponseHeadersRead, ct);
            if ((int)resp.StatusCode is >= 300 and < 400 && resp.Headers.Location is { } loc)
            {
                resp.Dispose();
                uri = loc.IsAbsoluteUri ? loc : new Uri(uri, loc);
                continue;
            }
            if (resp.StatusCode == HttpStatusCode.NotFound)
            {
                resp.Dispose();
                throw new UpdateException("Nenhuma versão publicada foi encontrada (404).");
            }
            if (!resp.IsSuccessStatusCode)
            {
                var code = (int)resp.StatusCode;
                resp.Dispose();
                throw new UpdateException($"O servidor respondeu {code}.");
            }
            return resp;
        }
        throw new UpdateException("Redirecionamentos demais.");
    }

    // ---------- download ----------
    /// <summary>Baixa para %LOCALAPPDATA%\TenshoEdition\updates\, confere tamanho e SHA-256. Em falha apaga o arquivo.</summary>
    public static async Task<string> DownloadAsync(PackageInfo pkg, bool allowLocal, IProgress<double>? progress, CancellationToken ct)
    {
        if (!Uri.TryCreate(pkg.Url, UriKind.Absolute, out var uri) || !UpdatePolicy.IsAllowed(uri, allowLocal))
            throw new UpdateException($"Endereço de download não permitido: {pkg.Url}");

        string dir = Path.Combine(AppPaths.Local, "updates");
        Directory.CreateDirectory(dir);
        string name = Path.GetFileName(uri.LocalPath);
        if (string.IsNullOrWhiteSpace(name) || name.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0) name = "update.bin";
        string dest = Path.Combine(dir, name);
        string part = dest + ".part";
        try
        {
            if (File.Exists(dest) && UpdatePolicy.VerifySha256(dest, pkg.Sha256)) { progress?.Report(1); return dest; }
            File.Delete(dest);
            if (uri.IsFile)
            {
                File.Copy(uri.LocalPath, part, true);
                progress?.Report(1);
            }
            else
            {
                using var resp = await SendFollowingAsync(uri, allowLocal, ct);
                long total = resp.Content.Headers.ContentLength ?? pkg.Size;
                await using var src = await resp.Content.ReadAsStreamAsync(ct);
                await using var dst = new FileStream(part, FileMode.Create, FileAccess.Write, FileShare.None, 81920, true);
                var buf = new byte[81920];
                long done = 0;
                int n;
                while ((n = await src.ReadAsync(buf, ct)) > 0)
                {
                    await dst.WriteAsync(buf.AsMemory(0, n), ct);
                    done += n;
                    if (total > 0) progress?.Report(Math.Min(1.0, (double)done / total));
                }
            }
            long len = new FileInfo(part).Length;
            if (pkg.Size > 0 && len != pkg.Size)
                throw new UpdateException($"Tamanho do arquivo baixado difere do esperado ({len} != {pkg.Size}).");
            if (!UpdatePolicy.VerifySha256(part, pkg.Sha256))
                throw new UpdateException("SHA-256 do arquivo baixado não confere; a atualização foi cancelada.");
            File.Move(part, dest, true);
            return dest;
        }
        catch
        {
            try { File.Delete(part); } catch { }
            try { if (File.Exists(dest) && !UpdatePolicy.VerifySha256(dest, pkg.Sha256)) File.Delete(dest); } catch { }
            throw;
        }
    }

    // ---------- só scripts ----------
    /// <summary>Extrai o zip, faz backup do que será substituído e copia por cima de {app}\automation\. Devolve a pasta de backup.</summary>
    public static string ApplyScripts(InstallInfo install, string zipPath, AppVersion newVersion)
    {
        string auto = Path.Combine(install.AppRoot, "automation");
        string tmp = Path.Combine(AppPaths.Local, "updates", "extract-" + Guid.NewGuid().ToString("N"));
        string backupBase = Path.Combine(install.AppRoot, "tensho", "backup");
        string backup = Path.Combine(backupBase, install.ScriptsVersion.Text);
        if (Directory.Exists(backup)) backup += "-" + DateTime.Now.ToString("yyyyMMddHHmmss");
        var done = new List<(string target, string? saved)>();
        try
        {
            ZipFile.ExtractToDirectory(zipPath, tmp);   // já recusa entradas fora da pasta de destino
            var files = Directory.GetFiles(tmp, "*", SearchOption.AllDirectories);
            if (files.Length == 0) throw new UpdateException("O pacote de scripts está vazio.");
            foreach (var f in files)
            {
                string rel = Path.GetRelativePath(tmp, f);
                string target = Path.GetFullPath(Path.Combine(auto, rel));
                if (!UpdatePolicy.IsInside(target, auto)) throw new UpdateException("Caminho inválido no pacote: " + rel);
                string? saved = null;
                if (File.Exists(target))
                {
                    if (SameContent(f, target)) continue;   // igual ao instalado: nem backup nem cópia
                    saved = Path.Combine(backup, rel);
                    Directory.CreateDirectory(Path.GetDirectoryName(saved)!);
                    File.Copy(target, saved, true);
                }
                Directory.CreateDirectory(Path.GetDirectoryName(target)!);
                File.Copy(f, target, true);
                done.Add((target, saved));
            }
            install.SaveScriptsVersion(newVersion);
            return backup;
        }
        catch
        {
            // desfaz o que já foi copiado
            foreach (var (target, saved) in done)
            {
                try { if (saved != null) File.Copy(saved, target, true); else File.Delete(target); } catch { }
            }
            throw;
        }
        finally
        {
            try { Directory.Delete(tmp, true); } catch { }
        }
    }

    private static bool SameContent(string a, string b)
    {
        var fa = new FileInfo(a); var fb = new FileInfo(b);
        return fa.Length == fb.Length && File.ReadAllBytes(a).AsSpan().SequenceEqual(File.ReadAllBytes(b));
    }

    // ---------- completa ----------
    /// <summary>Processos aegisub.exe que rodam de dentro da instalação (o Aegisub de outro lugar é ignorado).</summary>
    public static List<int> RunningAegisubInside(string appRoot)
    {
        var pids = new List<int>();
        foreach (var p in Process.GetProcessesByName("aegisub"))
        {
            try
            {
                if (UpdatePolicy.IsInside(p.MainModule?.FileName, appRoot)) pids.Add(p.Id);
            }
            catch { /* sem acesso ao processo (outro usuário/elevado): não é o nosso */ }
            finally { p.Dispose(); }
        }
        return pids;
    }

    /// <summary>Roda o instalador em silêncio (com barra de progresso) sobre a pasta atual. Devolve o PID.</summary>
    public static int LaunchSetup(InstallInfo install, string setupPath, bool relaunchCompanion)
    {
        string args = $"/SILENT /SUPPRESSMSGBOXES /NORESTART /DIR=\"{install.AppRoot}\"" + (relaunchCompanion ? " /RELAUNCH=1" : "");
        var p = Process.Start(new ProcessStartInfo(setupPath, args) { UseShellExecute = false })
                ?? throw new UpdateException("Não foi possível iniciar o instalador.");
        return p.Id;
    }
}
