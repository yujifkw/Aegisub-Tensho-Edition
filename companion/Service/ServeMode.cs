using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using TenshoEdition.Companion.Conversion;

namespace TenshoEdition.Companion.Service;

/// <summary>
/// Modo serviço (<c>TenshoPreview.exe --serve</c>): sem janela, uma requisição JSON por linha no stdin e uma
/// resposta JSON por linha no stdout. Usado pelo painel nativo do Aegisub (C++), que não chama .NET direto.
/// Operações: <c>ping</c>, <c>convert</c> (ASS para YTT), <c>proxy</c> (ffmpeg 720p para vídeos que o &lt;video&gt; não toca;
/// com <c>height</c> gera a cópia de trabalho em <see cref="AppPaths.CopyDir"/>), <c>cancel</c> (<c>target</c> = id do proxy)
/// e <c>probe</c> (codec e tamanho do vídeo).
/// As respostas podem sair fora de ordem (o campo <c>id</c> as identifica); encerra quando o stdin fecha.
/// </summary>
public static class ServeMode
{
    /// <summary>Procura o StyleOptions.xml do usuário a cada conversão (o arquivo pode mudar com o Aegisub aberto).</summary>
    public static int Run(Stream input, Stream output, Func<string?>? styleOptions = null, Func<string, IProgress<double>, CancellationToken, Task<string>>? proxy = null,
        Func<string, int, IProgress<double>, CancellationToken, Task<string>>? copy = null,
        Func<string, Task<ProxyMaker.ProbeInfo>>? probe = null)
    {
        styleOptions ??= () => AppSettings.Load().ResolveEffectiveStyleOptions();
        proxy ??= BuildProxyAsync;
        copy ??= BuildCopyAsync;
        probe ??= ProbeAsync;
        var proxyCts = new System.Collections.Concurrent.ConcurrentDictionary<string, CancellationTokenSource>();
        var utf8 = new UTF8Encoding(false);
        using var reader = new StreamReader(input, utf8);
        var writeLock = new object();
        bool outputClosed = false;
        void Send(JsonObject o)
        {
            if (outputClosed) return;
            lock (writeLock)
            {
                if (outputClosed) return;
                try
                {
                    string line = o.ToJsonString(new JsonSerializerOptions { Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping });
                    byte[] bytes = utf8.GetBytes(line + "\n");
                    output.Write(bytes, 0, bytes.Length);
                    output.Flush();
                }
                catch (Exception e) when (e is IOException or ObjectDisposedException or NotSupportedException)
                {
                    // Aegisub fechou o pipe (saiu/reiniciou o preview): não pode virar exceção em threadpool.
                    outputClosed = true;
                    CompanionLog.Write("stdout fechado: " + e.Message);
                }
                catch (Exception e)
                {
                    CompanionLog.Exception("falha ao responder", e);
                }
            }
        }

        using var cts = new CancellationTokenSource();
        var pending = new List<Task>();
        void Track(Func<Task> work)
        {
            Task t = Task.Run(async () =>
            {
                try { await work().ConfigureAwait(false); }
                catch (Exception e) { CompanionLog.Exception("tarefa do serviço", e); }
            });
            lock (pending) pending.Add(t);
            _ = t.ContinueWith(done =>
            {
                lock (pending) pending.Remove(done);
            }, CancellationToken.None, TaskContinuationOptions.ExecuteSynchronously, TaskScheduler.Default);
        }
        using var convertGate = new SemaphoreSlim(1, 1);
        string? text;
        while ((text = reader.ReadLine()) != null)
        {
            if (text.Length == 0) continue;
            JsonObject? req;
            try { req = JsonNode.Parse(text) as JsonObject; }
            catch (JsonException) { req = null; }
            if (req == null)
            {
                Send(new JsonObject { ["error"] = "requisição inválida (JSON esperado)" });
                continue;
            }
            JsonNode? id = req["id"]?.DeepClone();
            JsonObject Reply(JsonObject body) { if (id != null) body["id"] = id.DeepClone(); return body; }

            switch (req["op"]?.GetValue<string>())
            {
                case "ping":
                    Send(Reply(new JsonObject { ["pong"] = true }));
                    break;
                case "convert":
                {
                    string ass = req["ass"]?.GetValue<string>() ?? "";
                    string idLog = id?.ToJsonString() ?? "?";
                    // uma conversão por vez (o YTSubConverter não é feito para rodar em paralelo; evita disputa de CPU/RAM)
                    Track(async () =>
                    {
                        await convertGate.WaitAsync().ConfigureAwait(false);
                        try
                        {
                            CompanionLog.Write($"convert início id={idLog} chars={ass.Length}");
                            var r = YttConverter.TryConvert(ass, styleOptions());
                            CompanionLog.Write($"convert fim id={idLog} ok={r.Ytt != null} ms={r.Ms:0.0} ytt={(r.Ytt?.Length ?? 0)}");
                            Send(Reply(r.Ytt != null
                                ? new JsonObject { ["ytt"] = r.Ytt, ["ms"] = r.Ms, ["warnings"] = JsonSerializer.SerializeToNode(r.Warnings) }
                                : new JsonObject { ["error"] = r.Error ?? "Falha na conversão." }));
                        }
                        finally { convertGate.Release(); }
                    });
                    break;
                }
                case "proxy":
                {
                    string video = req["video"]?.GetValue<string>() ?? "";
                    int height = req["height"]?.GetValue<int>() ?? 0;   // 0 = proxy 720p do preview; >0 = cópia de trabalho
                    string idKey = id?.ToJsonString() ?? "";
                    var mine = CancellationTokenSource.CreateLinkedTokenSource(cts.Token);
                    if (idKey.Length > 0) proxyCts[idKey] = mine;
                    Track(async () =>
                    {
                        try
                        {
                            if (!File.Exists(video)) throw new FileNotFoundException("vídeo não encontrado: " + video);
                            var progress = new Progress<double>(p =>
                            {
                                try { Send(Reply(new JsonObject { ["progress"] = Math.Round(p, 3) })); }
                                catch (Exception e) { CompanionLog.Exception("progresso do proxy", e); }
                            });
                            string path = height > 0
                                ? await copy(video, height, progress, mine.Token)
                                : await proxy(video, progress, mine.Token);
                            Send(Reply(new JsonObject { ["path"] = path }));
                        }
                        catch (OperationCanceledException)
                        {
                            // cancelamento pedido (op cancel): avisa; o fim do serviço (stdin fechado) é silencioso
                            if (!cts.IsCancellationRequested) Send(Reply(new JsonObject { ["cancelled"] = true }));
                        }
                        catch (Exception e)
                        {
                            CompanionLog.Exception("proxy", e);
                            Send(Reply(new JsonObject { ["error"] = e.Message }));
                        }
                        finally { if (idKey.Length > 0) proxyCts.TryRemove(idKey, out _); mine.Dispose(); }
                    });
                    break;
                }
                case "cancel":
                {
                    string target = req["target"]?.ToJsonString() ?? "";
                    bool found = proxyCts.TryGetValue(target, out var tcts);
                    if (found) { try { tcts!.Cancel(); } catch (ObjectDisposedException) { found = false; } }
                    Send(Reply(new JsonObject { ["cancel"] = found }));
                    break;
                }
                case "probe":
                {
                    string video = req["video"]?.GetValue<string>() ?? "";
                    Track(async () =>
                    {
                        try
                        {
                            if (!File.Exists(video)) throw new FileNotFoundException("vídeo não encontrado: " + video);
                            var info = await probe(video);
                            Send(Reply(new JsonObject { ["codec"] = info.Codec, ["width"] = info.Width, ["height"] = info.Height }));
                        }
                        catch (Exception e)
                        {
                            CompanionLog.Exception("probe", e);
                            Send(Reply(new JsonObject { ["error"] = e.Message }));
                        }
                    });
                    break;
                }
                default:
                    Send(Reply(new JsonObject { ["error"] = "operação desconhecida" }));
                    break;
            }
        }
        // stdin fechou: cancela o que for longo (ffmpeg) e espera as respostas já em andamento
        cts.Cancel();
        Task[] waiting;
        lock (pending) waiting = pending.ToArray();
        try { Task.WaitAll(waiting, TimeSpan.FromSeconds(10)); } catch (AggregateException) { }
        return 0;
    }

    private static async Task<string> BuildCopyAsync(string video, int height, IProgress<double> progress, CancellationToken ct)
    {
        string ffmpeg = ProxyMaker.FindFfmpeg()
            ?? throw new InvalidOperationException("ffmpeg não encontrado no PATH (necessário para gerar a cópia)");
        return await ProxyMaker.BuildCopyAsync(ffmpeg, video, height, progress, ct);
    }

    private static async Task<ProxyMaker.ProbeInfo> ProbeAsync(string video)
    {
        string ffmpeg = ProxyMaker.FindFfmpeg()
            ?? throw new InvalidOperationException("ffmpeg não encontrado no PATH");
        return await ProxyMaker.ProbeAsync(ffmpeg, video);
    }

    private static async Task<string> BuildProxyAsync(string video, IProgress<double> progress, CancellationToken ct)
    {
        string ffmpeg = ProxyMaker.FindFfmpeg()
            ?? throw new InvalidOperationException("ffmpeg não encontrado no PATH (necessário para gerar o proxy)");
        return await ProxyMaker.BuildAsync(ffmpeg, video, progress, ct);
    }
}
