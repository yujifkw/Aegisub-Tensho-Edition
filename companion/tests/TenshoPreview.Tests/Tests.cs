using System.Diagnostics;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using TenshoEdition.Companion;
using TenshoEdition.Companion.Conversion;
using Xunit;

namespace TenshoEdition.Companion.Tests;

public class ConversionTests
{
    private static string RepoRoot()
    {
        for (var d = new DirectoryInfo(AppContext.BaseDirectory); d != null; d = d.Parent)
            if (File.Exists(Path.Combine(d.FullName, "PLAN.md"))) return d.FullName;
        throw new InvalidOperationException("raiz do repositório não encontrada");
    }

    [Fact]
    public void Conversao_igual_byte_a_byte_a_do_spike_ytsc_lib()
    {
        string root = RepoRoot();
        string ass = Path.Combine(root, "reference-kit", "calibracao.ass");
        string expectedFile = Path.Combine(Path.GetTempPath(), $"spike-{Guid.NewGuid():N}.ytt");
        try
        {
            var psi = new ProcessStartInfo("dotnet", $"run --project \"{Path.Combine(root, "spikes", "ytsc-lib")}\" -- \"{ass}\" \"{expectedFile}\"")
            { RedirectStandardOutput = true, RedirectStandardError = true, UseShellExecute = false };
            using var p = Process.Start(psi)!;
            p.StandardOutput.ReadToEnd(); p.StandardError.ReadToEnd();
            p.WaitForExit();
            Assert.Equal(0, p.ExitCode);

            // o spike grava com BOM; comparamos os bytes UTF-8 do texto convertido
            byte[] expected = File.ReadAllBytes(expectedFile);
            byte[] bom = [0xEF, 0xBB, 0xBF];
            byte[] ours = bom.Concat(System.Text.Encoding.UTF8.GetBytes(
                YttConverter.Convert(File.ReadAllText(ass), YttConverter.LoadStyleOptions(null)))).ToArray();
            Assert.Equal(expected, ours);
        }
        finally { try { File.Delete(expectedFile); } catch { } }
    }

    [Fact]
    public void Excecao_vira_mensagem_sem_derrubar()
    {
        var r = YttConverter.TryConvert("isto não é um ass\n[Events]\nDialogue: lixo", null);
        // pode converter vazio ou falhar; o que importa é não lançar
        Assert.True(r.Ytt != null || r.Error != null);
    }
}

public class DebounceTests
{
    [Fact]
    public async Task Resultado_velho_e_descartado()
    {
        var gate = new ManualResetEventSlim(false);
        var started = new SemaphoreSlim(0);
        var results = new List<string>();
        using var conv = new DebouncedConverter(ass =>
        {
            started.Release();
            if (ass == "lento") gate.Wait(2000); // simula conversão demorada
            return new ConversionResult(ass, 1, [], null);
        }, TimeSpan.FromMilliseconds(30));
        conv.Completed += r => { lock (results) results.Add(r.Ytt!); };

        conv.Submit("lento");
        Assert.True(await started.WaitAsync(2000));   // conversão antiga em andamento
        conv.Submit("novo");                          // chega ASS novo durante a conversão
        gate.Set();
        await Task.Delay(500);

        lock (results) Assert.Equal(["novo"], results);
    }

    [Fact]
    public async Task Rajada_de_submits_converte_so_o_ultimo()
    {
        int calls = 0;
        var results = new List<string>();
        using var conv = new DebouncedConverter(ass => { Interlocked.Increment(ref calls); return new ConversionResult(ass, 0, [], null); },
            TimeSpan.FromMilliseconds(80));
        conv.Completed += r => { lock (results) results.Add(r.Ytt!); };
        for (int i = 0; i < 5; i++) { conv.Submit("v" + i); await Task.Delay(10); }
        await Task.Delay(400);
        Assert.Equal(1, calls);
        lock (results) Assert.Equal(["v4"], results);
    }
}

public class CommandTests
{
    [Fact]
    public void Seq_repetido_e_ignorado()
    {
        var r = new CommandReader();
        const string json = """{"seq": 5, "cmd": "update", "video": "", "ms": null, "fps": null, "frame": null}""";
        Assert.NotNull(r.Accept(json));
        Assert.Null(r.Accept(json));
        Assert.Null(r.Accept(json.Replace("5", "4")));
        var next = r.Accept("""{"seq": 6, "cmd": "seek", "video": "C:\\v.mp4", "ms": 30000, "fps": 23.976, "frame": 719}""");
        Assert.NotNull(next);
        Assert.Equal("seek", next!.Cmd);
        Assert.Equal(30000, next.Ms);
        Assert.Equal(@"C:\v.mp4", next.Video);
        Assert.Equal(719, next.Frame);
    }

    [Fact]
    public void Arquivo_parcial_nao_consome_o_seq()
    {
        var r = new CommandReader();
        Assert.Null(r.Accept("""{"seq": 9, "cmd": "up"""));       // cortado no meio
        var ok = r.Accept("""{"seq": 9, "cmd": "update", "video": ""}""");
        Assert.NotNull(ok);                                          // o mesmo seq ainda vale depois de completo
    }

    [Fact]
    public void ReadFile_le_arquivo_do_disco()
    {
        string path = Path.Combine(Path.GetTempPath(), $"cmd-{Guid.NewGuid():N}.json");
        try
        {
            File.WriteAllText(path, """{"seq": 1, "cmd": "open", "video": "", "ms": 1500}""");
            var r = new CommandReader();
            Assert.Equal("open", r.ReadFile(path)!.Cmd);
            Assert.Null(r.ReadFile(path));
            Assert.Null(r.ReadFile(path + ".nao-existe"));
        }
        finally { File.Delete(path); }
    }
}

public class SettingsTests
{
    [Fact]
    public void StyleOptions_resolve_ao_lado_do_exe()
    {
        var s = new AppSettings { YtscExe = @"C:\ytsc\YTSubConverter.exe" };
        Assert.Equal(@"C:\ytsc\StyleOptions.xml", s.ResolveStyleOptions());
        s.StyleOptions = @"D:\x.xml";
        Assert.Equal(@"D:\x.xml", s.ResolveStyleOptions());
        Assert.Null(new AppSettings().ResolveStyleOptions());
    }
}

public class ServeModeTests
{
    private const string MiniAss =
        "[Script Info]\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 1080\n\n[V4+ Styles]\n" +
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n" +
        "Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,0,2,10,10,10,1\n\n" +
        "[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n" +
        "Dialogue: 0,0:00:01.00,0:00:03.00,Default,,0,0,0,,Olá mundo\n";

    /// <summary>Roda o serviço com as linhas dadas e devolve as respostas (uma por linha) já como JSON.</summary>
    private static List<JsonObject> Roda(string[] linhas, Func<string, IProgress<double>, CancellationToken, Task<string>>? proxy = null,
        Func<string, int, IProgress<double>, CancellationToken, Task<string>>? copy = null, Func<string, Task<ProxyMaker.ProbeInfo>>? probe = null)
    {
        var entrada = new MemoryStream(Encoding.UTF8.GetBytes(string.Join("\n", linhas) + "\n"));
        var saida = new MemoryStream();
        int code = Service.ServeMode.Run(entrada, saida, () => null, proxy, copy, probe);
        Assert.Equal(0, code);
        string txt = Encoding.UTF8.GetString(saida.ToArray());
        return txt.Split('\n', StringSplitOptions.RemoveEmptyEntries).Select(l => (JsonObject)JsonNode.Parse(l)!).ToList();
    }

    private static string Req(object o) => JsonSerializer.Serialize(o);

    [Fact]
    public void Ping_responde_pong_com_o_id()
    {
        var r = Roda([Req(new { id = 7, op = "ping" })]);
        Assert.Single(r);
        Assert.Equal(7, r[0]["id"]!.GetValue<int>());
        Assert.True(r[0]["pong"]!.GetValue<bool>());
    }

    [Fact]
    public void Convert_devolve_ytt_igual_ao_da_biblioteca()
    {
        var r = Roda([Req(new { id = 1, op = "convert", ass = MiniAss })]);
        string ytt = r[0]["ytt"]!.GetValue<string>();
        Assert.Equal(1, r[0]["id"]!.GetValue<int>());
        Assert.Equal(YttConverter.Convert(MiniAss, YttConverter.LoadStyleOptions(null)), ytt);
        Assert.Contains("Olá mundo", ytt);   // acentos passam intactos pelo JSON/UTF-8
    }

    [Fact]
    public void Varias_requisicoes_respondem_cada_uma_com_seu_id()
    {
        var r = Roda([Req(new { id = 1, op = "convert", ass = MiniAss }), Req(new { id = 2, op = "ping" }), Req(new { id = 3, op = "convert", ass = MiniAss })]);
        Assert.Equal(new[] { 1, 2, 3 }, r.Select(x => x["id"]!.GetValue<int>()).OrderBy(i => i).ToArray());
    }

    [Fact]
    public void Linha_invalida_e_operacao_desconhecida_dao_erro_sem_derrubar()
    {
        var r = Roda(["isto não é json", Req(new { id = 5, op = "xyz" }), Req(new { id = 6, op = "ping" })]);
        Assert.Equal(3, r.Count);
        Assert.NotNull(r[0]["error"]);
        Assert.NotNull(r.First(x => x["id"]?.GetValue<int>() == 5)["error"]);
        Assert.True(r.First(x => x["id"]?.GetValue<int>() == 6)["pong"]!.GetValue<bool>());
    }

    [Fact]
    public void Proxy_usa_a_funcao_injetada_e_relata_progresso()
    {
        string video = Path.GetTempFileName();
        try
        {
            var r = Roda([Req(new { id = 9, op = "proxy", video })], (v, p, ct) => { p.Report(0.5); return Task.FromResult(@"C:\proxy\x.mp4"); });
            Assert.Equal(@"C:\proxy\x.mp4", r.Last(x => x["path"] != null)["path"]!.GetValue<string>());
        }
        finally { File.Delete(video); }
    }

    [Fact]
    public void Proxy_com_height_usa_a_funcao_de_copia_com_a_altura_pedida()
    {
        string video = Path.GetTempFileName();
        try
        {
            int alturaVista = 0;
            var r = Roda([Req(new { id = 3, op = "proxy", video, height = 1080 })], proxy: (v, p, ct) => Task.FromResult("720"),
                copy: (v, h, p, ct) => { alturaVista = h; p.Report(0.25); return Task.FromResult(@"C:\proxies\x-1080p-aabbccdd.mp4"); });
            Assert.Equal(1080, alturaVista);
            Assert.Equal(@"C:\proxies\x-1080p-aabbccdd.mp4", r.Last(x => x["path"] != null)["path"]!.GetValue<string>());
        }
        finally { File.Delete(video); }
    }

    [Fact]
    public void Probe_devolve_codec_e_tamanho()
    {
        string video = Path.GetTempFileName();
        try
        {
            var r = Roda([Req(new { id = 4, op = "probe", video })], probe: v => Task.FromResult(new ProxyMaker.ProbeInfo("hevc", 3840, 2160)));
            Assert.Equal("hevc", r[0]["codec"]!.GetValue<string>());
            Assert.Equal(3840, r[0]["width"]!.GetValue<int>());
            Assert.Equal(2160, r[0]["height"]!.GetValue<int>());
        }
        finally { File.Delete(video); }
    }

    [Fact]
    public void Cancel_interrompe_o_proxy_e_responde_cancelled_com_o_id_original()
    {
        string video = Path.GetTempFileName();
        try
        {
            using var inPipe = new System.IO.Pipes.AnonymousPipeServerStream(System.IO.Pipes.PipeDirection.Out);
            using var inRead = new System.IO.Pipes.AnonymousPipeClientStream(System.IO.Pipes.PipeDirection.In, inPipe.ClientSafePipeHandle);
            var saida = new MemoryStream();
            var started = new ManualResetEventSlim();
            var run = Task.Run(() => Service.ServeMode.Run(inRead, saida, () => null, null,
                async (v, h, p, ct) => { started.Set(); await Task.Delay(Timeout.Infinite, ct); return ""; }));
            var w = new StreamWriter(inPipe, new UTF8Encoding(false)) { AutoFlush = true };
            w.WriteLine(Req(new { id = 11, op = "proxy", video, height = 1080 }));
            Assert.True(started.Wait(10000));
            w.WriteLine(Req(new { id = 12, op = "cancel", target = 11 }));
            // espera as duas respostas antes de fechar o stdin (fechar cancelaria tudo em silêncio)
            for (int i = 0; i < 100; i++)
            {
                string txt;
                lock (saida) txt = Encoding.UTF8.GetString(saida.ToArray());
                if (txt.Contains("\"cancelled\"") && txt.Contains("\"cancel\"")) break;
                Thread.Sleep(100);
            }
            w.Close();
            Assert.True(run.Wait(15000));
            var r = Encoding.UTF8.GetString(saida.ToArray()).Split('\n', StringSplitOptions.RemoveEmptyEntries).Select(l => (JsonObject)JsonNode.Parse(l)!).ToList();
            Assert.Contains(r, x => x["id"]?.GetValue<int>() == 11 && x["cancelled"]?.GetValue<bool>() == true);
            Assert.Contains(r, x => x["id"]?.GetValue<int>() == 12 && x["cancel"]?.GetValue<bool>() == true);
        }
        finally { File.Delete(video); }
    }

    [Fact]
    public void Proxy_de_video_inexistente_da_erro()
    {
        var r = Roda([Req(new { id = 2, op = "proxy", video = @"C:\nao\existe.mkv" })]);
        Assert.NotNull(r[0]["error"]);
    }

    [Fact]
    public void Saida_fechada_nao_lanca_excecao()
    {
        var entrada = new MemoryStream(Encoding.UTF8.GetBytes(
            Req(new { id = 1, op = "convert", ass = MiniAss }) + "\n" +
            Req(new { id = 2, op = "ping" }) + "\n"));
        var saida = new MemoryStream();
        saida.Dispose();   // simula o pipe fechado quando o Aegisub fecha no meio da conversão
        int code = Service.ServeMode.Run(entrada, saida, () => null);
        Assert.Equal(0, code);
    }

    [Fact]
    public void Executavel_real_em_modo_serve_converte_pelo_stdin()
    {
        string? exe = Path.Combine(AppContext.BaseDirectory, "TenshoPreview.exe");
        if (!File.Exists(exe)) return;   // só existe quando o companion foi compilado ao lado
        var psi = new ProcessStartInfo(exe, "--serve")
        {
            RedirectStandardInput = true, RedirectStandardOutput = true, UseShellExecute = false, CreateNoWindow = true,
            StandardOutputEncoding = new UTF8Encoding(false),
        };
        psi.Environment["TENSHO_SETTINGS_DIR"] = Path.Combine(Path.GetTempPath(), "tensho-serve-test");
        using var p = Process.Start(psi)!;
        try
        {
            p.StandardInput.WriteLine(Req(new { id = 1, op = "convert", ass = MiniAss }));
            p.StandardInput.Flush();
            string? line = p.StandardOutput.ReadLineAsync().WaitAsync(TimeSpan.FromSeconds(30)).GetAwaiter().GetResult();
            Assert.NotNull(line);
            Assert.Contains("Olá mundo", (string)JsonNode.Parse(line!)!["ytt"]!);
            p.StandardInput.Close();   // stdin fechado encerra o processo
            Assert.True(p.WaitForExit(15000));
            Assert.Equal(0, p.ExitCode);
        }
        finally { if (!p.HasExited) p.Kill(true); }
    }
}


public class ProxyCopyTests
{
    [Fact]
    public void ParseProbe_le_codec_e_tamanho_do_primeiro_video()
    {
        const string err = "Input #0, matroska,webm, from 'a.mkv':\n  Stream #0:0: Video: hevc (Main 10), yuv420p10le(tv, bt709), 3840x2160 [SAR 1:1 DAR 16:9], 24 fps, 24 tbr (default)\n  Stream #0:1: Audio: aac (LC), 48000 Hz, stereo, fltp (default)\n";
        var p = ProxyMaker.ParseProbe(err)!;
        Assert.Equal("hevc", p.Codec);
        Assert.Equal(3840, p.Width);
        Assert.Equal(2160, p.Height);
        var h264 = ProxyMaker.ParseProbe("  Stream #0:0(und): Video: h264 (High) (avc1 / 0x31637661), yuv420p(tv, bt709, progressive), 1920x1080 [SAR 1:1 DAR 16:9], 3000 kb/s, 30 fps\n")!;
        Assert.Equal("h264", h264.Codec);
        Assert.Equal(1080, h264.Height);
        Assert.Null(ProxyMaker.ParseProbe("Stream #0:0: Audio: mp3, 44100 Hz\n"));
    }

    [Fact]
    public void CopyPathFor_usa_nome_altura_e_hash_curto_na_pasta_dada_e_muda_com_o_arquivo()
    {
        string dir = Path.Combine(Path.GetTempPath(), "tensho-copy-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(dir);
        string video = Path.Combine(dir, "Meu: vídeo?.mkv".Replace(':', '_').Replace('?', '_'));
        File.WriteAllText(video, "a");
        try
        {
            string dest = Path.Combine(dir, "proxies");
            string a = ProxyMaker.CopyPathFor(video, 1080, dest);
            Assert.StartsWith(dest, a);
            Assert.Matches(@"-1080p-[0-9a-f]{8}\.mp4$", a);
            Assert.StartsWith("Meu_ vídeo_-1080p-", Path.GetFileName(a));
            Assert.Equal(a, ProxyMaker.CopyPathFor(video, 1080, dest));
            File.WriteAllText(video, "aa");   // tamanho diferente: outro hash
            Assert.NotEqual(a, ProxyMaker.CopyPathFor(video, 1080, dest));
            Assert.Equal("video", ProxyMaker.SafeStem("..."));
        }
        finally { Directory.Delete(dir, true); }
    }

    private static string? Ffmpeg() => ProxyMaker.FindFfmpeg();

    private static string Sintetico(string ffmpeg, string dir, string size, string codec = "libx264")
    {
        string v = Path.Combine(dir, $"fonte-{size}-{codec}.mp4");
        var psi = new ProcessStartInfo(ffmpeg) { UseShellExecute = false, CreateNoWindow = true, RedirectStandardError = true, RedirectStandardInput = true };
        foreach (string a in new[] { "-y", "-nostdin", "-f", "lavfi", "-i", $"testsrc2=size={size}:rate=24:duration=2", "-f", "lavfi", "-i", "sine=frequency=440:duration=2",
            "-c:v", codec, "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", v }) psi.ArgumentList.Add(a);
        using var p = Process.Start(psi)!;
        p.StandardInput.Close();
        p.StandardError.ReadToEnd();
        Assert.True(p.WaitForExit(60000));
        Assert.Equal(0, p.ExitCode);
        return v;
    }

    [Fact]
    public async Task BuildCopyAsync_gera_1080p_do_4k_e_reaproveita_na_segunda_vez()
    {
        string? ff = Ffmpeg();
        if (ff == null) return;   // sem ffmpeg no PATH: teste de integração não se aplica
        string dir = Path.Combine(Path.GetTempPath(), "tensho-copy-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(dir);
        try
        {
            string src = Sintetico(ff, dir, "3840x2160");
            string dest = Path.Combine(dir, "proxies");
            double ultimo = 0;
            string r = await ProxyMaker.BuildCopyAsync(ff, src, 1080, new Progress<double>(p => ultimo = p), CancellationToken.None, dest);
            Assert.True(File.Exists(r));
            Assert.StartsWith(dest, r);
            var info = await ProxyMaker.ProbeAsync(ff, r);
            Assert.Equal(1080, info.Height);
            Assert.Equal(1920, info.Width);
            Assert.Equal("h264", info.Codec);
            Assert.Empty(Directory.GetFiles(dest, "*.part.mp4"));
            var t = File.GetLastWriteTimeUtc(r);
            string again = await ProxyMaker.BuildCopyAsync(ff, src, 1080, new Progress<double>(), CancellationToken.None, dest);
            Assert.Equal(r, again);
            Assert.Equal(t, File.GetLastWriteTimeUtc(again));   // reaproveitou, não regravou
        }
        finally { try { Directory.Delete(dir, true); } catch { } }
    }

    [Fact]
    public async Task BuildCopyAsync_cancelado_apaga_o_parcial_e_nao_deixa_o_arquivo_final()
    {
        string? ff = Ffmpeg();
        if (ff == null) return;
        string dir = Path.Combine(Path.GetTempPath(), "tensho-copy-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(dir);
        try
        {
            string src = Sintetico(ff, dir, "3840x2160");
            string dest = Path.Combine(dir, "proxies");
            using var cts = new CancellationTokenSource();
            var task = ProxyMaker.BuildCopyAsync(ff, src, 1080, new Progress<double>(p => { if (p > 0.05) cts.Cancel(); }), cts.Token, dest);
            cts.CancelAfter(1500);   // garante o cancelamento mesmo se o progresso demorar
            await Assert.ThrowsAnyAsync<OperationCanceledException>(() => task);
            Assert.Empty(Directory.Exists(dest) ? Directory.GetFiles(dest) : []);
        }
        finally { try { Directory.Delete(dir, true); } catch { } }
    }
}
