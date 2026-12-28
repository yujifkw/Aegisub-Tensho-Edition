using System.Diagnostics;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace TenshoEdition.Companion.YouTube;

/// <summary>
/// <c>TenshoPreview.exe --youtube [arquivo.ass] [--lang pt|en] [--theme dark]</c>: a janela "Legendas do YouTube".
/// Uma janela só: chamada de novo, troca a legenda atual e traz a que já está aberta para a frente.
/// </summary>
public sealed class YouTubeForm : Form, IYouTubeShell
{
    private readonly WebView2 _web = new() { Dock = DockStyle.Fill };
    private readonly YouTubeManager _manager;
    private readonly bool _pt, _dark;
    private readonly CancellationTokenSource _closing = new();

    private static string CurrentFile => Path.Combine(YouTubeStore.Dir, "current.txt");

    public static int Run(string[] args)
    {
        string? Opt(string name) { int i = Array.IndexOf(args, name); return i >= 0 && i + 1 < args.Length ? args[i + 1] : null; }
        string ass = Opt("--youtube") is { } a && !a.StartsWith("--") ? Path.GetFullPath(a) : "";
        string suffix = AppPaths.TestRoot is { } tr ? "." + Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(tr.ToLowerInvariant())))[..12] : "";
        Directory.CreateDirectory(YouTubeStore.Dir);
        File.WriteAllText(CurrentFile, ass);

        using var show = new EventWaitHandle(false, EventResetMode.AutoReset, @"Local\TenshoYouTube.Show" + suffix);
        using var mutex = new Mutex(true, @"Local\TenshoYouTube.Single" + suffix, out bool first);
        if (!first) { show.Set(); return 0; }

        ApplicationConfiguration.Initialize();
        using var form = new YouTubeForm(ass, !string.Equals(Opt("--lang"), "en", StringComparison.OrdinalIgnoreCase), Opt("--theme") == "dark");
        new Thread(() =>
        {
            try { while (show.WaitOne()) form.BeginInvoke(form.Refocus); }
            catch (Exception e) when (e is InvalidOperationException or ObjectDisposedException) { }
        }) { IsBackground = true }.Start();
        Application.Run(form);
        return 0;
    }

    private YouTubeForm(string ass, bool portuguese, bool dark)
    {
        _pt = portuguese;
        _dark = dark;
        _manager = new YouTubeManager(new YouTubeStore(), new HttpClient { Timeout = TimeSpan.FromMinutes(2) }, this, portuguese) { AssPath = ass };
        Text = portuguese ? "Legendas do YouTube" : "YouTube subtitles";
        AutoScaleDimensions = new SizeF(96F, 96F);
        AutoScaleMode = AutoScaleMode.Dpi;
        ClientSize = new Size(1040, 680);
        MinimumSize = new Size(760, 480);
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = dark ? Color.FromArgb(0x1f, 0x1f, 0x23) : Color.White;
        _web.DefaultBackgroundColor = BackColor;
        using (var ico = typeof(YouTubeForm).Assembly.GetManifestResourceStream("youtube.ico")!) Icon = new Icon(ico);
        Controls.Add(_web);
        Load += async (_, _) => await InitAsync();
        FormClosing += (_, _) => _closing.Cancel();
    }

    private void Refocus()
    {
        try { _manager.AssPath = File.ReadAllText(CurrentFile); } catch (IOException) { }
        if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
        TopMost = true; TopMost = false;
        Activate();
        Post(new JsonObject { ["type"] = "state", ["data"] = _manager.State() });
    }

    [System.Runtime.InteropServices.DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int value, int size);

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        int on = _dark ? 1 : 0;
        DwmSetWindowAttribute(Handle, 20, ref on, sizeof(int));   // barra de título escura (Windows 10 2004+; antes disso, ignora)
    }

    private async Task InitAsync()
    {
        try
        {
            string ui = Path.Combine(AppContext.BaseDirectory, "youtube-ui");
            string data = Path.Combine(AppPaths.Local, "webview-youtube");
            Directory.CreateDirectory(data);
            await _web.EnsureCoreWebView2Async(await CoreWebView2Environment.CreateAsync(null, data));
            var core = _web.CoreWebView2;
            core.SetVirtualHostNameToFolderMapping("youtube.tensho", ui, CoreWebView2HostResourceAccessKind.DenyCors);
            core.NavigationStarting += (_, e) => { if (!Uri.TryCreate(e.Uri, UriKind.Absolute, out var u) || u.Host != "youtube.tensho") e.Cancel = true; };
            core.NewWindowRequested += (_, e) => e.Handled = true;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.WebMessageReceived += async (_, e) => await OnMessageAsync(e.WebMessageAsJson);
            core.Navigate($"https://youtube.tensho/index.html?lang={(_pt ? "pt" : "en")}&theme={(_dark ? "dark" : "light")}");
        }
        catch (Exception e)
        {
            CompanionLog.Exception("janela do YouTube", e);
            MessageBox.Show(this, (_pt ? "Não foi possível iniciar o WebView2:\n" : "Could not start WebView2:\n") + e.Message, Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
            Close();
        }
    }

    private void Post(JsonObject o) { if (!IsDisposed && _web.CoreWebView2 is { } c) c.PostWebMessageAsJson(o.ToJsonString()); }

    private async Task OnMessageAsync(string json)
    {
        if (JsonNode.Parse(json) is not JsonObject req) return;
        var reply = new JsonObject { ["type"] = "reply", ["id"] = req["id"]?.DeepClone() };
        try { reply["data"] = await _manager.RunAsync(req, _closing.Token); }
        catch (OperationCanceledException) { return; }
        catch (YouTubeException e) { reply["error"] = e.Code; reply["detail"] = e.Message; CompanionLog.Write($"youtube {req["op"]}: {e.Code}"); }
        catch (Exception e) { reply["error"] = "api"; reply["detail"] = e.Message; CompanionLog.Exception("youtube " + req["op"], e); }
        Post(reply);
    }

    // ---- IYouTubeShell ----
    public string? PickFile(string kind)
    {
        using var d = new OpenFileDialog
        {
            Filter = kind == "client" ? "client_secret.json|*.json" : (_pt ? "Legendas" : "Subtitles") + "|*.ass;*.ytt;*.srt;*.sbv;*.vtt;*.ttml",
        };
        return d.ShowDialog(this) == DialogResult.OK ? d.FileName : null;
    }

    public string? PickSave(string suggested)
    {
        string ext = Path.GetExtension(suggested);
        using var d = new SaveFileDialog { FileName = suggested, DefaultExt = ext, Filter = ext + "|*" + ext + "|*.*|*.*" };
        return d.ShowDialog(this) == DialogResult.OK ? d.FileName : null;
    }

    public void OpenUrl(string url) => Process.Start(new ProcessStartInfo(url) { UseShellExecute = true })?.Dispose();
    public void Reveal(string file) => Process.Start("explorer.exe", "/select,\"" + file + "\"")?.Dispose();
}
