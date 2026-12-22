using System.Text.Json;

namespace TenshoEdition.Companion;

/// <summary>Conteúdo de command.json escrito pelo Lua (ou pelo simulate.ps1).</summary>
public sealed record PreviewCommand(long Seq, string Cmd, string Video, double? Ms, double? Fps, long? Frame);

/// <summary>Lê command.json, processando cada seq uma única vez e tolerando arquivo parcial.</summary>
public sealed class CommandReader
{
    private long _lastSeq = long.MinValue;

    public static PreviewCommand? Parse(string json)
    {
        try
        {
            using var doc = JsonDocument.Parse(json);
            var r = doc.RootElement;
            if (r.ValueKind != JsonValueKind.Object) return null;
            if (!r.TryGetProperty("seq", out var seq) || seq.ValueKind != JsonValueKind.Number) return null;
            if (!r.TryGetProperty("cmd", out var cmd) || cmd.ValueKind != JsonValueKind.String) return null;
            return new PreviewCommand(
                (long)seq.GetDouble(),
                cmd.GetString()!,
                r.TryGetProperty("video", out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() ?? "" : "",
                Num(r, "ms"), Num(r, "fps"), Num(r, "frame") is { } f ? (long)f : null);
        }
        catch (JsonException) { return null; } // arquivo pela metade
    }

    private static double? Num(JsonElement r, string name) =>
        r.TryGetProperty(name, out var e) && e.ValueKind == JsonValueKind.Number ? e.GetDouble() : null;

    /// <summary>Devolve o comando se for novo (seq maior que o último visto); senão null.</summary>
    public PreviewCommand? Accept(string json)
    {
        var cmd = Parse(json);
        if (cmd == null || cmd.Seq <= _lastSeq) return null;
        _lastSeq = cmd.Seq;
        return cmd;
    }

    /// <summary>Lê o arquivo com poucas tentativas (pode estar em uso ou ainda sendo renomeado).</summary>
    public PreviewCommand? ReadFile(string path)
    {
        string? text = ReadTextRetry(path);
        return text == null ? null : Accept(text);
    }

    public static string? ReadTextRetry(string path, int tries = 6, int waitMs = 40)
    {
        for (int i = 0; i < tries; i++)
        {
            try
            {
                using var fs = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
                using var sr = new StreamReader(fs, new System.Text.UTF8Encoding(false), true);
                return sr.ReadToEnd();
            }
            catch (FileNotFoundException) { return null; }
            catch (DirectoryNotFoundException) { return null; }
            catch (IOException) { Thread.Sleep(waitMs); }
            catch (UnauthorizedAccessException) { Thread.Sleep(waitMs); }
        }
        return null;
    }
}

/// <summary>Observa a pasta de troca e avisa quando command.json muda (FileSystemWatcher + varredura de segurança).</summary>
public sealed class ExchangeWatcher : IDisposable
{
    private readonly FileSystemWatcher _fsw;
    private readonly System.Threading.Timer _poll;
    private readonly string _commandPath;
    private int _pending;

    /// <summary>Disparado em thread de fundo; o consumidor deve ler o arquivo.</summary>
    public event Action? Changed;

    public ExchangeWatcher(string dir)
    {
        Directory.CreateDirectory(dir);
        _commandPath = Path.Combine(dir, "command.json");
        _fsw = new FileSystemWatcher(dir) { NotifyFilter = NotifyFilters.FileName | NotifyFilters.LastWrite | NotifyFilters.Size };
        FileSystemEventHandler h = (_, e) => { if (IsCommand(e.Name)) Notify(); };
        _fsw.Created += h;
        _fsw.Changed += h;
        _fsw.Renamed += (_, e) => { if (IsCommand(e.Name)) Notify(); };
        _fsw.EnableRaisingEvents = true;
        // o watcher pode perder eventos sob carga; a varredura barata garante o processamento
        _poll = new System.Threading.Timer(_ =>
        {
            try { if (File.Exists(_commandPath)) Notify(); }
            catch (Exception e) { CompanionLog.Exception("varredura da pasta de troca", e); }
        }, null, 1000, 700);
    }

    private static bool IsCommand(string? name) => string.Equals(name, "command.json", StringComparison.OrdinalIgnoreCase);

    private void Notify()
    {
        // junta rajadas de eventos em uma notificação
        if (Interlocked.Exchange(ref _pending, 1) == 1) return;
        _ = Task.Run(async () =>
        {
            try
            {
                await Task.Delay(30);
                Interlocked.Exchange(ref _pending, 0);
                Changed?.Invoke();
            }
            catch (Exception e)
            {
                CompanionLog.Exception("aviso de comando", e);
            }
        });
    }

    public void Dispose()
    {
        _poll.Dispose();
        _fsw.Dispose();
    }
}
