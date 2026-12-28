using System.Text;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using TenshoEdition.Companion.Conversion;

namespace TenshoEdition.Companion.YouTube;

/// <summary>O que a janela pede ao sistema (diálogos de arquivo, navegador, Explorer). Trocado nos testes.</summary>
public interface IYouTubeShell
{
    string? PickFile(string kind);              // "client" (json) ou "subtitle"
    string? PickSave(string suggested);
    void OpenUrl(string url);
    void Reveal(string file);
}

/// <summary>Operações da janela "Legendas do YouTube": recebe { op, ... } da página e devolve um objeto JSON.</summary>
public sealed class YouTubeManager
{
    private readonly YouTubeStore _store;
    private readonly GoogleAuth _auth;
    private readonly YouTubeApi _api;
    private readonly ApprovalLinks _links;
    private readonly IYouTubeShell _shell;
    private readonly bool _pt;
    private CancellationTokenSource? _signIn;

    /// <summary>.ass aberto no Aegisub (salvo em disco); vazio se não houver.</summary>
    public string AssPath { get; set; } = "";

    public YouTubeManager(YouTubeStore store, HttpClient http, IYouTubeShell shell, bool portuguese, Action<string>? openBrowser = null, string? approvalServer = null)
    {
        _store = store;
        _shell = shell;
        _pt = portuguese;
        _links = new ApprovalLinks(http, approvalServer);
        _auth = new GoogleAuth(http, openBrowser ?? shell.OpenUrl, _links);
        _api = new YouTubeApi(http, store.Spend);
    }

    public JsonObject State()
    {
        var list = new JsonArray();
        foreach (var c in _store.Channels) list.Add(new JsonObject { ["id"] = c.Id, ["title"] = c.Title, ["thumb"] = c.Thumb, ["approved"] = c.Approved });
        foreach (var c in _store.Guests) list.Add(new JsonObject { ["id"] = c.Id, ["title"] = c.Title, ["thumb"] = c.Thumb, ["guest"] = true });
        var asks = new JsonArray();
        foreach (var r in _store.Requests) asks.Add(new JsonObject { ["id"] = r.Id, ["label"] = r.Label, ["link"] = ApprovalLinks.Link(r), ["expires"] = r.Expires });
        return new JsonObject
        {
            ["requests"] = asks,
            ["hasClient"] = _store.Client != null, ["channels"] = list, ["quota"] = _store.QuotaUsed,
            ["ass"] = File.Exists(AssPath) ? Path.GetFileName(AssPath) : "",
        };
    }

    private static string Str(JsonObject r, string k) => r[k]?.GetValue<string>() ?? "";

    /// <summary>Id do vídeo num link (watch, youtu.be, shorts, live, embed, Studio) ou o próprio id; null se não reconhecer.</summary>
    public static string? VideoId(string text)
    {
        text = text.Trim();
        if (Regex.IsMatch(text, "^[A-Za-z0-9_-]{11}$")) return text;
        var m = Regex.Match(text, @"(?:youtu\.be/|[?&]v=|/shorts/|/live/|/embed/|studio\.youtube\.com/video/)([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])");
        return m.Success ? m.Groups[1].Value : null;
    }

    /// <summary>Filtro da API para um link de canal (/channel/, @nome, /user/, Studio), um @nome ou um id; null se não reconhecer.</summary>
    public static string? ChannelFilter(string text)
    {
        text = text.Trim();
        var m = Regex.Match(text, @"(?:^|/channel/)(UC[A-Za-z0-9_-]{22})(?![A-Za-z0-9_-])");
        if (m.Success) return "id=" + m.Groups[1].Value;
        m = Regex.Match(text, @"(?:^|youtube\.com/)(@[^/?#&\s]+)", RegexOptions.IgnoreCase);
        if (m.Success) return "forHandle=" + Uri.EscapeDataString(Uri.UnescapeDataString(m.Groups[1].Value));
        m = Regex.Match(text, @"youtube\.com/user/([^/?#&\s]+)", RegexOptions.IgnoreCase);
        return m.Success ? "forUsername=" + Uri.EscapeDataString(Uri.UnescapeDataString(m.Groups[1].Value)) : null;
    }

    /// <summary>Autorização para ler dados: a do próprio canal ou, num canal acompanhado, a de qualquer canal conectado (só dados públicos).</summary>
    private YouTubeApi.TokenSource Reader(JsonObject r, CancellationToken ct) =>
        Token(_store.Find(Str(r, "channel")) ?? _store.Channels.FirstOrDefault() ?? throw new YouTubeException("expired"), ct);

    private LinkedChannel Channel(JsonObject r) => _store.Find(Str(r, "channel")) ?? throw new YouTubeException("expired");
    private OAuthClient Client() => _store.Client ?? throw new YouTubeException("no_client");
    private YouTubeApi.TokenSource Token(LinkedChannel ch, CancellationToken ct) => renew => _auth.AccessAsync(_store.Client, ch, renew, ct);

    /// <summary>O arquivo a enviar: a legenda aberta (convertida para YTT na hora) ou um arquivo escolhido.</summary>
    private byte[] Subtitle(JsonObject r)
    {
        string path = Str(r, "file");
        if (path.Length == 0) path = AssPath;
        if (path.Length == 0 || !File.Exists(path)) throw new YouTubeException("no_subtitle");
        string ext = Path.GetExtension(path).ToLowerInvariant();
        if (ext != ".ass")
        {
            if (new FileInfo(path).Length > 20 * 1024 * 1024) throw new YouTubeException("too_big");
            return File.ReadAllBytes(path);
        }
        var res = YttConverter.TryConvert(File.ReadAllText(path), AppSettings.Load().ResolveEffectiveStyleOptions());
        return Encoding.UTF8.GetBytes(res.Ytt ?? throw new YouTubeException("convert", res.Error ?? ""));
    }

    /// <summary>Procura aprovações novas. Um pedido com problema não atrapalha os outros.</summary>
    private async Task<JsonObject> CheckApprovalsAsync(CancellationToken ct)
    {
        var added = new JsonArray();
        var gone = new JsonArray();
        foreach (var ask in _store.Requests)
        {
            try
            {
                if (await _links.ClaimAsync(ask, ct) is not { } refresh) continue;
                var probe = new LinkedChannel { Id = "pedido:" + ask.Id, RefreshToken = refresh, Approved = true };
                var ch = await _api.MyChannelAsync(renew => _auth.AccessAsync(null, probe, renew, ct), ct);
                // o canal já conectado pelo próprio login continua com a autorização dele
                if (_store.Find(ch.Id) is not { Approved: false })
                {
                    ch.RefreshToken = refresh;
                    ch.Approved = true;
                    _store.Put(ch);
                }
                _store.RemoveRequest(ask.Id);
                added.Add(new JsonObject { ["id"] = ch.Id, ["title"] = ch.Title });
                try { await _links.CloseAsync(ask, ct); } catch (YouTubeException e) { CompanionLog.Write("aprovação: fechar " + e.Code); }   // some sozinho em 7 dias
            }
            catch (YouTubeException e) when (e.Code is "approval_gone" or "expired")
            {
                _store.RemoveRequest(ask.Id);
                gone.Add(ask.Label);
            }
            catch (YouTubeException e) { CompanionLog.Write("aprovação: " + e.Code); }   // tenta de novo na próxima
        }
        var s = State();
        s["approved"] = added;
        s["gone"] = gone;
        return s;
    }

    private static bool IsStyled(byte[] file) => Encoding.UTF8.GetString(file, 0, Math.Min(file.Length, 400)).Contains("<timedtext");

    public async Task<JsonObject> RunAsync(JsonObject r, CancellationToken ct = default)
    {
        switch (Str(r, "op"))
        {
            case "state": return State();

            case "importClient":
            {
                if (_shell.PickFile("client") is not { } file) return State();
                _store.SetClient(OAuthClient.Parse(File.ReadAllText(file)) ?? throw new YouTubeException("bad_client"));
                return State();
            }
            case "signIn":
            {
                var client = Client();
                _signIn?.Cancel();
                using var mine = _signIn = CancellationTokenSource.CreateLinkedTokenSource(ct);
                mine.CancelAfter(TimeSpan.FromMinutes(5));
                try
                {
                    var (access, refresh) = await _auth.SignInAsync(client, DonePage(), mine.Token);
                    var ch = await _api.MyChannelAsync(_ => Task.FromResult(access), mine.Token);
                    ch.RefreshToken = refresh;
                    _store.Put(ch);
                    var s = State();
                    s["added"] = ch.Id;
                    return s;
                }
                catch (OperationCanceledException) { throw new YouTubeException("cancelled"); }
                finally { if (ReferenceEquals(_signIn, mine)) _signIn = null; }
            }
            case "askApproval":
            {
                // quem pede precisa ter o próprio canal conectado: é ele que o artista vê
                var own = _store.Find(Str(r, "channel")) is { Approved: false } c ? c : _store.Channels.FirstOrDefault(x => !x.Approved) ?? throw new YouTubeException("own_channel");
                var ask = await _links.CreateAsync(await _auth.AccessAsync(Client(), own, false, ct), Str(r, "label"), ct);
                _store.AddRequest(ask);
                var s = State();
                s["asked"] = ask.Id;
                return s;
            }
            case "checkApprovals": return await CheckApprovalsAsync(ct);
            case "cancelApproval":
            {
                if (_store.Requests.FirstOrDefault(x => x.Id == Str(r, "request")) is not { } ask) return State();
                try { await _links.CloseAsync(ask, ct); }
                catch (YouTubeException e) when (e.Code == "approval_gone") { }
                _store.RemoveRequest(ask.Id);
                return State();
            }
            case "watch": _shell.OpenUrl("https://www.youtube.com/watch?v=" + (VideoId(Str(r, "video")) ?? throw new YouTubeException("bad_link"))); return new JsonObject();
            case "cloud": _shell.OpenUrl("https://console.cloud.google.com/apis/library/youtube.googleapis.com"); return new JsonObject();
            case "cancelSignIn": _signIn?.Cancel(); return new JsonObject();
            case "signOut":
            {
                if (_store.Find(Str(r, "channel")) is { } ch) { await _auth.RevokeAsync(ch); _store.Remove(ch.Id); }
                return State();
            }

            case "videos":
            {
                var guest = _store.FindGuest(Str(r, "channel"));
                var o = await _api.UploadsAsync(Reader(r, ct), guest?.Uploads ?? Channel(r).Uploads, Str(r, "page"), ct);
                if (guest == null) return o;
                var list = o["videos"]!.AsArray();
                foreach (var it in list.Where(v => guest.Saved.Any(s => s.Id == v!["id"]?.GetValue<string>())).ToList()) list.Remove(it);
                if (Str(r, "page").Length == 0)
                    for (int i = 0; i < guest.Saved.Count; i++)
                        list.Insert(i, new JsonObject { ["id"] = guest.Saved[i].Id, ["title"] = guest.Saved[i].Title, ["saved"] = true });
                return o;
            }
            case "addGuest":
            {
                string link = Str(r, "link");
                var token = Token(_store.Channels.FirstOrDefault() ?? throw new YouTubeException("expired"), ct);
                string? filter = ChannelFilter(link);
                if (filter == null && VideoId(link) is { } vid)
                {
                    try { filter = "id=" + (await _api.VideoAsync(token, vid, ct))["channelId"]?.GetValue<string>(); }
                    catch (YouTubeException e) when (e.Code == "not_found") { throw new YouTubeException("private_link"); }
                }
                var c = await _api.ChannelAsync(token, filter ?? throw new YouTubeException("bad_channel"), ct) ?? throw new YouTubeException("bad_channel");
                if (_store.Find(c.Id) == null) _store.PutGuest(new GuestChannel { Id = c.Id, Title = c.Title, Thumb = c.Thumb, Uploads = c.Uploads });
                var s = State();
                s["added"] = c.Id;
                return s;
            }
            case "removeGuest": _store.RemoveGuest(Str(r, "channel")); return State();
            case "saveVideo": _store.SaveVideo(Str(r, "channel"), VideoId(Str(r, "video")) ?? throw new YouTubeException("bad_link"), r["title"]?.GetValue<string>()); return new JsonObject();
            case "video":
            {
                string id = VideoId(Str(r, "link")) ?? throw new YouTubeException("bad_link");
                JsonObject v;
                // vídeo privado de um canal em que a pessoa é só convidada: a API diz que não existe, mas o Studio abre
                try { v = await _api.VideoAsync(Reader(r, ct), id, ct); }
                catch (YouTubeException e) when (e.Code == "not_found") { return new JsonObject { ["id"] = id, ["mine"] = false }; }
                v["mine"] = _store.Find(Str(r, "channel")) is { } ch && v["channelId"]?.GetValue<string>() == ch.Id;
                return v;
            }
            case "tracks":
                return new JsonObject { ["tracks"] = await _api.TracksAsync(Token(Channel(r), ct), Str(r, "video"), ct), ["quota"] = _store.QuotaUsed };

            case "pickSubtitle":
            {
                string? f = _shell.PickFile("subtitle");
                return new JsonObject { ["file"] = f ?? "", ["name"] = f == null ? "" : Path.GetFileName(f) };
            }
            case "add":
            {
                byte[] file = Subtitle(r);
                string id = await _api.InsertAsync(Token(Channel(r), ct), Str(r, "video"), Str(r, "lang"), Str(r, "name"), r["draft"]?.GetValue<bool>() ?? false, file, ct);
                return new JsonObject { ["id"] = id };
            }
            case "replace":
                await _api.ReplaceAsync(Token(Channel(r), ct), Str(r, "track"), Subtitle(r), ct);
                return new JsonObject();
            case "draft":
                await _api.SetDraftAsync(Token(Channel(r), ct), Str(r, "track"), r["draft"]!.GetValue<bool>(), ct);
                return new JsonObject();
            case "delete":
                await _api.DeleteAsync(Token(Channel(r), ct), Str(r, "track"), ct);
                return new JsonObject();
            case "rename": return await RenameAsync(r, ct);

            case "download":
            {
                byte[] file = await _api.DownloadAsync(Token(Channel(r), ct), Str(r, "track"), ct);
                string safe = string.Concat(Str(r, "title").Select(c => Path.GetInvalidFileNameChars().Contains(c) ? '_' : c));
                if (_shell.PickSave(safe + (IsStyled(file) ? ".ytt" : ".sbv")) is { } to) File.WriteAllBytes(to, file);
                return new JsonObject();
            }
            case "studio":
            {
                // canais em que a pessoa é só convidada: a API do YouTube não os aceita, o Studio aceita
                string id = VideoId(Str(r, "video")) ?? throw new YouTubeException("bad_link");
                if (File.Exists(AssPath))
                {
                    byte[] ytt = Subtitle(new JsonObject());
                    string dir = Path.Combine(YouTubeStore.Dir, "studio");
                    Directory.CreateDirectory(dir);
                    string to = Path.Combine(dir, Path.GetFileNameWithoutExtension(AssPath) + ".ytt");
                    File.WriteAllBytes(to, ytt);
                    _shell.Reveal(to);
                }
                _shell.OpenUrl("https://studio.youtube.com/video/" + id + "/translations");
                return new JsonObject();
            }
            default: throw new YouTubeException("api", "op");
        }
    }

    /// <summary>
    /// Troca o nome ou o idioma. A API não altera nenhum dos dois, então a faixa é baixada, enviada de novo com os dados novos e
    /// só depois a antiga é apagada (com uma cópia no computador). Se o arquivo devolvido não tiver os estilos do YTT, para e
    /// pergunta antes (<c>unstyled</c>), a menos que venha <c>force</c> ou <c>useCurrent</c> (usar a legenda aberta).
    /// </summary>
    private async Task<JsonObject> RenameAsync(JsonObject r, CancellationToken ct)
    {
        var token = Token(Channel(r), ct);
        string track = Str(r, "track");
        byte[] file;
        if (r["useCurrent"]?.GetValue<bool>() == true) file = Subtitle(new JsonObject());
        else
        {
            file = await _api.DownloadAsync(token, track, ct);
            string dir = Path.Combine(YouTubeStore.Dir, "backup");
            Directory.CreateDirectory(dir);
            File.WriteAllBytes(Path.Combine(dir, $"{Str(r, "video")}_{DateTime.Now:yyyyMMdd-HHmmss}" + (IsStyled(file) ? ".ytt" : ".sbv")), file);
            if (!IsStyled(file) && r["force"]?.GetValue<bool>() != true) return new JsonObject { ["unstyled"] = true };
        }
        string id = await _api.InsertAsync(token, Str(r, "video"), Str(r, "lang"), Str(r, "name"), r["draft"]?.GetValue<bool>() ?? false, file, ct);
        try { await _api.DeleteAsync(token, track, ct); }
        catch (YouTubeException e) { throw new YouTubeException("old_left", e.Message); }
        return new JsonObject { ["id"] = id };
    }

    private string DonePage()
    {
        string h = _pt ? "Canal conectado" : "Channel connected", p = _pt ? "Pode fechar esta aba e voltar ao Aegisub." : "You can close this tab and go back to Aegisub.";
        return "<!doctype html><meta charset=utf-8><title>Tensho</title><body style=\"font:16px 'Segoe UI',sans-serif;background:#1f1f23;color:#ececf0;display:grid;place-content:center;height:100vh;margin:0;text-align:center\"><h1 style=\"font-size:22px\">" + h + "</h1><p>" + p + "</p>";
    }
}
