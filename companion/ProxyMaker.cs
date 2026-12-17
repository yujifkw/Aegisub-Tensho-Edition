using System.Diagnostics;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace TenshoEdition.Companion;

/// <summary>Gera um proxy H.264/AAC 720p com o ffmpeg do PATH para vídeos que o navegador não toca (MKV, HEVC...).</summary>
public static partial class ProxyMaker
{
    /// <summary>Caminho completo do ffmpeg no PATH, ou null.</summary>
    public static string? FindFfmpeg()
    {
        string? path = Environment.GetEnvironmentVariable("PATH");
        if (path == null) return null;
        foreach (string dir in path.Split(Path.PathSeparator, StringSplitOptions.RemoveEmptyEntries))
        {
            try
            {
                string candidate = Path.Combine(dir.Trim('"'), "ffmpeg.exe");
                if (File.Exists(candidate)) return candidate;
            }
            catch (ArgumentException) { }
        }
        return null;
    }

    /// <summary>Caminho do proxy para um vídeo (hash de caminho + tamanho + data).</summary>
    public static string ProxyPathFor(string video, string? proxyDir = null)
    {
        var info = new FileInfo(video);
        string key = $"{info.FullName.ToLowerInvariant()}|{info.Length}|{info.LastWriteTimeUtc.Ticks}";
        string hash = Convert.ToHexString(SHA1.HashData(Encoding.UTF8.GetBytes(key)))[..16].ToLowerInvariant();
        return Path.Combine(proxyDir ?? AppPaths.ProxyDir, hash + ".mp4");
    }

    /// <summary>
    /// Gera (ou reaproveita) o proxy 720p. <paramref name="progress"/> recebe 0..1. Devolve o caminho do proxy
    /// ou lança exceção se o ffmpeg falhar.
    /// </summary>
    public static Task<string> BuildAsync(string ffmpeg, string video, IProgress<double> progress, CancellationToken ct)
        => BuildCoreAsync(ffmpeg, video, ProxyPathFor(video), 720, false, progress, ct);

    /// <summary>
    /// Cópia de trabalho (etapa 2.5): H.264 com <paramref name="height"/> de altura no máximo, keyframes frequentes (navegação leve)
    /// e áudio AAC. Vai para <see cref="AppPaths.CopyDir"/>, nunca ao lado do original, e é reaproveitada se o original não mudou.
    /// </summary>
    public static Task<string> BuildCopyAsync(string ffmpeg, string video, int height, IProgress<double> progress, CancellationToken ct, string? dir = null)
        => BuildCoreAsync(ffmpeg, video, CopyPathFor(video, height, dir), height, true, progress, ct);

    /// <summary>"nome-1080p-ab12cd34.mp4" em <see cref="AppPaths.CopyDir"/>; o hash cobre caminho, tamanho e data do original.</summary>
    public static string CopyPathFor(string video, int height, string? dir = null)
    {
        var info = new FileInfo(video);
        string key = $"{info.FullName.ToLowerInvariant()}|{info.Length}|{info.LastWriteTimeUtc.Ticks}";
        string hash = Convert.ToHexString(SHA1.HashData(Encoding.UTF8.GetBytes(key)))[..8].ToLowerInvariant();
        return Path.Combine(dir ?? AppPaths.CopyDir, $"{SafeStem(Path.GetFileNameWithoutExtension(video))}-{height}p-{hash}.mp4");
    }

    /// <summary>Nome do arquivo sem caracteres proibidos no Windows, no máximo 60 caracteres.</summary>
    public static string SafeStem(string stem)
    {
        var sb = new StringBuilder();
        foreach (char c in stem)
            sb.Append(Array.IndexOf(Path.GetInvalidFileNameChars(), c) >= 0 || c == '%' ? '_' : c);
        string r = sb.ToString().Trim().TrimEnd('.');
        if (r.Length > 60) r = r[..60].TrimEnd();
        return r.Length == 0 ? "video" : r;
    }

    private static async Task<string> BuildCoreAsync(string ffmpeg, string video, string output, int height, bool copy, IProgress<double> progress, CancellationToken ct)
    {
        if (File.Exists(output)) return output;
        Directory.CreateDirectory(Path.GetDirectoryName(output)!);
        string partial = output + ".part.mp4";
        if (File.Exists(partial)) File.Delete(partial);

        var psi = new ProcessStartInfo(ffmpeg)
        {
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardInput = true,   // no modo --serve o stdin herdado seria o do protocolo; o ffmpeg o leria
            RedirectStandardOutput = true,
            RedirectStandardError = true,
        };
        var args = new List<string>
        {
            "-y", "-nostdin", "-hide_banner", "-nostats", "-i", video,
            "-vf", $"scale=-2:'min({height},ih)'", "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p",
        };
        // cópia de trabalho: um keyframe a cada 12 quadros (seek e passo a passo leves) e só vídeo + áudio
        if (copy) args.AddRange(["-g", "12", "-keyint_min", "12", "-sc_threshold", "0", "-sn", "-dn", "-map", "0:v:0", "-map", "0:a:0?"]);
        args.AddRange(["-c:a", "aac", "-b:a", copy ? "192k" : "128k", "-movflags", "+faststart", "-progress", "pipe:1", partial]);
        foreach (string a in args) psi.ArgumentList.Add(a);

        using var proc = Process.Start(psi) ?? throw new InvalidOperationException("não foi possível iniciar o ffmpeg");
        proc.StandardInput.Close();
        double duration = 0;
        var errTail = new StringBuilder();

        try
        {
            var errTask = Task.Run(async () =>
            {
                string? line;
                while ((line = await proc.StandardError.ReadLineAsync(ct)) != null)
                {
                    var m = DurationRx().Match(line);
                    if (m.Success && duration == 0)
                        duration = int.Parse(m.Groups[1].Value) * 3600 + int.Parse(m.Groups[2].Value) * 60
                            + double.Parse(m.Groups[3].Value, CultureInfo.InvariantCulture);
                    if (errTail.Length > 2000) errTail.Remove(0, 1000);
                    errTail.AppendLine(line);
                }
            }, ct);

            using var reg = ct.Register(() => { try { proc.Kill(true); } catch { } });
            string? l;
            while ((l = await proc.StandardOutput.ReadLineAsync(ct)) != null)
            {
                if (l.StartsWith("out_time_us=", StringComparison.Ordinal) && duration > 0
                    && long.TryParse(l.AsSpan(12), out long us))
                    progress.Report(Math.Clamp(us / 1e6 / duration, 0, 1));
            }
            await proc.WaitForExitAsync(ct);
            await errTask;
        }
        catch (OperationCanceledException)
        {
            // cancelado: mata o ffmpeg e apaga o arquivo parcial
            try { proc.Kill(true); } catch { }
            proc.WaitForExit(3000);
            try { File.Delete(partial); } catch { }
            throw;
        }
        if (proc.ExitCode != 0)
        {
            try { File.Delete(partial); } catch { }
            throw new InvalidOperationException($"ffmpeg terminou com código {proc.ExitCode}: {errTail}".Trim());
        }
        File.Move(partial, output, true);
        return output;
    }

    /// <summary>Resultado de <see cref="ProbeAsync"/>.</summary>
    public sealed record ProbeInfo(string Codec, int Width, int Height);

    /// <summary>Lê codec e tamanho do primeiro vídeo do arquivo (<c>ffmpeg -i</c>, que imprime os streams e sai).</summary>
    public static async Task<ProbeInfo> ProbeAsync(string ffmpeg, string video, CancellationToken ct = default)
    {
        var psi = new ProcessStartInfo(ffmpeg)
        {
            UseShellExecute = false, CreateNoWindow = true,
            RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true,
        };
        foreach (string a in new[] { "-nostdin", "-hide_banner", "-i", video }) psi.ArgumentList.Add(a);
        using var proc = Process.Start(psi) ?? throw new InvalidOperationException("não foi possível iniciar o ffmpeg");
        proc.StandardInput.Close();
        var outTask = proc.StandardOutput.ReadToEndAsync(ct);
        string err = await proc.StandardError.ReadToEndAsync(ct);
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeout.CancelAfter(TimeSpan.FromSeconds(30));
        try { await proc.WaitForExitAsync(timeout.Token); }
        catch (OperationCanceledException) { try { proc.Kill(true); } catch { } throw; }
        await outTask;
        return ParseProbe(err) ?? throw new InvalidOperationException("o ffmpeg não achou vídeo no arquivo");
    }

    /// <summary>Extrai codec e tamanho da linha "Stream #0:0: Video: h264 (High), yuv420p, 1920x1080 ...".</summary>
    public static ProbeInfo? ParseProbe(string ffmpegStderr)
    {
        var m = VideoStreamRx().Match(ffmpegStderr);
        return m.Success
            ? new ProbeInfo(m.Groups[1].Value.ToLowerInvariant(), int.Parse(m.Groups[2].Value), int.Parse(m.Groups[3].Value))
            : null;
    }

    [GeneratedRegex(@"Stream #\d+:\d+[^\r\n]*?: Video: (\w+)[^\r\n]*?[ ,](\d{2,5})x(\d{2,5})(?=[ ,\[])")]
    private static partial Regex VideoStreamRx();

    [GeneratedRegex(@"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)")]
    private static partial Regex DurationRx();
}
