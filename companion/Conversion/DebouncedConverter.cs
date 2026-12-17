namespace TenshoEdition.Companion.Conversion;

/// <summary>
/// Converte o ASS mais recente numa thread de fundo, com debounce. Se chegar um ASS novo enquanto
/// converte, o resultado antigo é descartado (só o último gera <see cref="Completed"/>).
/// </summary>
public sealed class DebouncedConverter : IDisposable
{
    private readonly Func<string, ConversionResult> _convert;
    private readonly TimeSpan _delay;
    private readonly object _gate = new();
    private readonly object _convertLock = new();
    private CancellationTokenSource? _cts;
    private long _version;

    /// <summary>Disparado numa thread de fundo, só para o resultado da versão mais nova.</summary>
    public event Action<ConversionResult>? Completed;

    public DebouncedConverter(Func<string, ConversionResult> convert, TimeSpan? delay = null)
    {
        _convert = convert;
        _delay = delay ?? TimeSpan.FromMilliseconds(300);
    }

    public void Submit(string assText)
    {
        long version;
        CancellationToken token;
        lock (_gate)
        {
            _cts?.Cancel();
            _cts = new CancellationTokenSource();
            token = _cts.Token;
            version = ++_version;
        }
        _ = Task.Run(async () =>
        {
            try { await Task.Delay(_delay, token); }
            catch (OperationCanceledException) { return; }

            ConversionResult result;
            lock (_convertLock) // uma conversão por vez
            {
                if (IsStale(version)) return;
                result = _convert(assText);
            }
            if (!IsStale(version)) Completed?.Invoke(result);
        });
    }

    private bool IsStale(long version) { lock (_gate) return version != _version; }

    public void Dispose()
    {
        lock (_gate) { _cts?.Cancel(); _version++; }
    }
}
