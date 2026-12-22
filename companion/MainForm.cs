using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using TenshoEdition.Companion.Conversion;
using TenshoEdition.Companion.Update;

namespace TenshoEdition.Companion;

/// <summary>Janela única: WebView2 com a página do renderer; recebe comandos pela pasta de troca.</summary>
public sealed class MainForm : Form
{
    private readonly WebView2 _web = new() { Dock = DockStyle.Fill };
    private readonly AppSettings _settings = AppSettings.Load();
    private readonly CommandReader _reader = new();
    private readonly DebouncedConverter _converter;
    private ExchangeWatcher? _watcher;
    private readonly string _commandPath = Path.Combine(AppPaths.Exchange, "command.json");
    private readonly string _livePath = Path.Combine(AppPaths.Exchange, "live.ass");

    private bool _pageReady;
    private ConversionResult? _lastResult;
    private string? _currentVideo;     // caminho original pedido pelo Lua
    private string? _servedVideo;      // arquivo realmente servido (original ou proxy)
    private string? _videoUrl;
    private readonly HashSet<char> _mappedDrives = new();
    private double _fps = 30000.0 / 1001.0;
    private string _status = "";
    private CancellationTokenSource? _proxyCts;
    private DateTime _liveStamp;
    private long _liveLength = -1;

    private readonly UpdateController _updates;
    private readonly bool _forceCheck;
    private bool _autoCheckDone;
    private UpdateBanner? _banner;

    public MainForm(bool checkUpdatesNow = false)
    {
        _forceCheck = checkUpdatesNow;
        _updates = new UpdateController(InstallInfo.Detect(AppContext.BaseDirectory), _settings);
        Text = "Tensho Preview YT";
        ClientSize = new Size(1100, 700);
        MinimumSize = new Size(480, 320);
        Controls.Add(_web);
        ApplySavedBounds();

        _converter = new DebouncedConverter(ass => YttConverter.TryConvert(ass, _settings.ResolveEffectiveStyleOptions()));
        _converter.Completed += r => { try { BeginInvoke(() => OnConverted(r)); } catch (Exception e) when (e is InvalidOperationException or ObjectDisposedException) { } };

        Load += async (_, _) => await InitWebAsync();
        FormClosing += (_, _) => SaveBounds();
    }

    public void BringToFront2()
    {
        if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
        Show();
        TopMost = true;   // o Windows costuma negar o foco a um processo em segundo plano; isto força
        TopMost = false;
        Activate();
    }

    // ---------- janela ----------
    private void ApplySavedBounds()
    {
        if (_settings.WindowWidth is int w && _settings.WindowHeight is int h && _settings.WindowX is int x && _settings.WindowY is int y)
        {
            var rect = new Rectangle(x, y, Math.Max(w, 480), Math.Max(h, 320));
            if (Screen.AllScreens.Any(s => s.WorkingArea.IntersectsWith(rect)))
            {
                StartPosition = FormStartPosition.Manual;
                Bounds = rect;
            }
        }
        if (_settings.Maximized) WindowState = FormWindowState.Maximized;
    }

    private void SaveBounds()
    {
        var b = WindowState == FormWindowState.Normal ? Bounds : base.RestoreBounds;
        _settings.WindowX = b.X; _settings.WindowY = b.Y; _settings.WindowWidth = b.Width; _settings.WindowHeight = b.Height;
        _settings.Maximized = WindowState == FormWindowState.Maximized;
        _settings.Save();
    }

    // ---------- WebView2 ----------
    private async Task InitWebAsync()
    {
        try
        {
            string? app = AppPaths.FindAppFolder();
            if (app == null)
            {
                MessageBox.Show("Página do preview não encontrada. Rode 'npm run build:app' em renderer/ e recompile o companion.",
                    Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
                Close();
                return;
            }
            Directory.CreateDirectory(AppPaths.WebViewData);
            var env = await CoreWebView2Environment.CreateAsync(null, AppPaths.WebViewData);
            await _web.EnsureCoreWebView2Async(env);
            var core = _web.CoreWebView2;
            core.SetVirtualHostNameToFolderMapping("app.tensho", app, CoreWebView2HostResourceAccessKind.Allow);
            foreach (var drive in DriveInfo.GetDrives())
            {
                if (drive.DriveType is not (DriveType.Fixed or DriveType.Removable)) continue;
                char letter = char.ToLowerInvariant(drive.Name[0]);
                core.SetVirtualHostNameToFolderMapping($"video-{letter}.tensho", drive.Name, CoreWebView2HostResourceAccessKind.Allow);
                _mappedDrives.Add(letter);
            }
            // a página é só nossa: bloqueia qualquer navegação para fora dos hosts mapeados
            core.NavigationStarting += (_, e) =>
            {
                if (!Uri.TryCreate(e.Uri, UriKind.Absolute, out var u) || u.Host != "app.tensho") e.Cancel = true;
            };
            core.WebMessageReceived += (_, e) => OnPageMessage(e.WebMessageAsJson);
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Navigate("https://app.tensho/index.html");

            _watcher = new ExchangeWatcher(AppPaths.Exchange);
            _watcher.Changed += () => { try { BeginInvoke(ProcessCommand); } catch (Exception e) when (e is InvalidOperationException or ObjectDisposedException) { } };
        }
        catch (Exception e)
        {
            MessageBox.Show("Não foi possível iniciar o WebView2 (o runtime está instalado?):\n" + e.Message,
                Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
            Close();
        }
    }

    private void Post(object message)
    {
        if (!_pageReady || _web.CoreWebView2 == null) return;
        _web.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(message));
    }

    private void SetStatus(string text)
    {
        _status = text;
        Post(new { type = "status", text });
    }

    private void OnPageMessage(string json)
    {
        JsonNode? node;
        try { node = JsonNode.Parse(json); } catch (JsonException) { return; }
        switch (node?["type"]?.GetValue<string>())
        {
            case "ready":
                _pageReady = true;
                PushState();
                if (!_autoCheckDone)
                {
                    _autoCheckDone = true;
                    if (_forceCheck) _ = RunCheckAsync(manual: true);
                    else if (_updates.Enabled && UpdateController.AutoCheckDue(_settings, DateTime.UtcNow)) _ = RunCheckAsync(manual: false);
                }
                break;
            case "updateAction":
                OnUpdateAction(node["action"]?.GetValue<string>());
                break;
            case "settings":
                if (node["view"]?.GetValue<string>() is { } view) _settings.View = view;
                if (node["viewer"]?.GetValue<string>() is { } viewer) _settings.Viewer = viewer;
                if (node["controls"]?.GetValue<bool>() is { } controls) _settings.Controls = controls;
                if (node["speed"]?.GetValue<double>() is { } speed && speed > 0) _settings.Speed = speed;
                if (node["loop"]?.GetValue<bool>() is { } loop) _settings.Loop = loop;
                _settings.Save();
                break;
            case "videoError":
                OnVideoError();
                break;
        }
    }

    /// <summary>Reenvia o estado atual para a página (ao ficar pronta ou ao recarregar).</summary>
    private void PushState()
    {
        Post(new { type = "settings", view = _settings.View, viewer = _settings.Viewer, controls = _settings.Controls, speed = _settings.Speed, loop = _settings.Loop });
        Post(new { type = "fps", fps = _fps });
        if (_videoUrl != null) Post(new { type = "video", url = _videoUrl });
        if (_lastResult?.Ytt != null) PostYtt(_lastResult);
        if (_status.Length > 0) Post(new { type = "status", text = _status });
        if (_banner != null) PostBanner(_banner);
    }

    // ---------- atualizações ----------
    private void PostBanner(UpdateBanner b)
    {
        _banner = b.Visible ? b : null;
        Post(new { type = "update", visible = b.Visible, text = b.Text, notes = b.Notes, canApply = b.CanApply, busy = b.Busy, error = b.Error, laterLabel = b.LaterLabel });
    }

    /// <summary>Chamado pela macro do Aegisub (--check-updates) numa janela já aberta.</summary>
    public void CheckUpdatesNow()
    {
        BringToFront2();
        _ = RunCheckAsync(manual: true);
    }

    private async Task RunCheckAsync(bool manual)
    {
        var b = await _updates.CheckAsync(manual);
        if (b != null) PostBanner(b);
        else if (manual) PostBanner(new UpdateBanner(false, ""));
    }

    private void OnUpdateAction(string? action)
    {
        if (action == "later")
        {
            _updates.Dismiss();
            PostBanner(new UpdateBanner(false, ""));
        }
        else if (action == "apply")
        {
            _ = _updates.ApplyAsync(b => { try { BeginInvoke(() => PostBanner(b)); } catch (Exception e) when (e is InvalidOperationException or ObjectDisposedException) { } },
                () => { try { BeginInvoke(Close); } catch (Exception e) when (e is InvalidOperationException or ObjectDisposedException) { } }, relaunch: true);
        }
    }

    private void PostYtt(ConversionResult r) =>
        Post(new { type = "ytt", text = r.Ytt, ms = r.Ms, warnings = r.Warnings });

    // ---------- comandos da pasta de troca ----------
    private void ProcessCommand()
    {
        if (_web.CoreWebView2 == null) return;
        var cmd = _reader.ReadFile(_commandPath);
        if (cmd == null) return;

        if (cmd.Fps is double fps && fps > 0 && Math.Abs(fps - _fps) > 1e-9)
        {
            _fps = fps;
            Post(new { type = "fps", fps });
        }
        if (!string.IsNullOrEmpty(cmd.Video)) SetVideo(cmd.Video);
        LoadLive();
        if (cmd.Cmd is "open" or "seek" && cmd.Ms is double ms)
            Post(new { type = "seek", t = ms / 1000.0 });
        if (cmd.Cmd == "open") BringToFront2();
    }

    /// <summary>Lê live.ass se mudou desde a última leitura e manda converter.</summary>
    private void LoadLive()
    {
        try
        {
            var fi = new FileInfo(_livePath);
            if (!fi.Exists) { Post(new { type = "error", text = "live.ass não encontrado na pasta de troca." }); return; }
            if (fi.LastWriteTimeUtc == _liveStamp && fi.Length == _liveLength) return;
            string? text = CommandReader.ReadTextRetry(_livePath);
            if (text == null) return;
            _liveStamp = fi.LastWriteTimeUtc;
            _liveLength = fi.Length;
            SetStatus("convertendo…");
            _converter.Submit(text);
        }
        catch (IOException) { }
    }

    private void OnConverted(ConversionResult r)
    {
        if (r.Ytt == null)
        {
            Post(new { type = "error", text = r.Error ?? "Falha na conversão." });
            SetStatus("");
            return;
        }
        _lastResult = r;
        SetStatus("");
        PostYtt(r);
    }

    // ---------- vídeo ----------
    private void SetVideo(string path)
    {
        if (string.Equals(path, _currentVideo, StringComparison.OrdinalIgnoreCase)) return;
        if (!File.Exists(path)) { Post(new { type = "error", text = $"Vídeo não encontrado: {path}" }); return; }
        _proxyCts?.Cancel();
        _currentVideo = path;
        Serve(path);
    }

    private void Serve(string path)
    {
        _servedVideo = path;
        // O WebView2 só serve um nome de host mapeado ANTES da primeira navegação (remapear depois não
        // funciona). Por isso cada unidade de disco ganha um host fixo (video-e.tensho -> E:\) no início,
        // e o caminho do vídeo vai no URL.
        string root = Path.GetPathRoot(path) ?? "";
        if (root.Length < 2 || root[1] != ':' || !_mappedDrives.Contains(char.ToLowerInvariant(root[0])))
        {
            Post(new { type = "error", text = $"Vídeo em local não suportado (use uma unidade local): {path}" });
            return;
        }
        string rel = path[root.Length..].Replace('\\', '/');
        string escaped = string.Join("/", rel.Split('/').Select(Uri.EscapeDataString));
        _videoUrl = $"https://video-{char.ToLowerInvariant(root[0])}.tensho/{escaped}";
        Post(new { type = "video", url = _videoUrl });
    }

    private async void OnVideoError()
    {
        if (_currentVideo == null || _servedVideo == null) return;
        if (!string.Equals(_servedVideo, _currentVideo, StringComparison.OrdinalIgnoreCase))
        {
            Post(new { type = "error", text = "O proxy gerado também não toca. Veja o vídeo original." });
            return;
        }
        string? ffmpeg = ProxyMaker.FindFfmpeg();
        if (ffmpeg == null)
        {
            Post(new { type = "error", text = "O navegador não toca este vídeo (formato/codec). Instale o ffmpeg e coloque no PATH para gerar um proxy automaticamente." });
            return;
        }
        _proxyCts?.Cancel();
        var cts = _proxyCts = new CancellationTokenSource();
        string original = _currentVideo;
        try
        {
            string proxyPath = ProxyMaker.ProxyPathFor(original);
            if (!File.Exists(proxyPath)) SetStatus("gerando proxy 720p… 0%");
            var progress = new Progress<double>(p => SetStatus($"gerando proxy 720p… {(int)(p * 100)}%"));
            string proxy = await ProxyMaker.BuildAsync(ffmpeg, original, progress, cts.Token);
            if (cts.IsCancellationRequested || _currentVideo != original) return;
            SetStatus("");
            Serve(proxy);
        }
        catch (OperationCanceledException) { }
        catch (Exception e)
        {
            SetStatus("");
            Post(new { type = "error", text = "Falha ao gerar o proxy: " + e.Message });
        }
    }

    protected override void OnFormClosed(FormClosedEventArgs e)
    {
        _proxyCts?.Cancel();
        _watcher?.Dispose();
        _converter.Dispose();
        base.OnFormClosed(e);
    }
}
