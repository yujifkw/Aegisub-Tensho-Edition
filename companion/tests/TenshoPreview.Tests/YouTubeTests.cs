using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Text.Json.Nodes;
using TenshoEdition.Companion.YouTube;
using Xunit;

namespace TenshoEdition.Companion.Tests;

/// <summary>Legendas do YouTube contra um Google falso: login, listagem, envio, renomear e erros. Nada sai para a internet.</summary>
[Collection("tensho-env")]
public class YouTubeTests : IDisposable
{
    private sealed class FakeGoogle : HttpMessageHandler
    {
        public readonly List<(string Method, string Url, string Body, string Auth)> Calls = new();
        public Func<string, string, (int, string)?>? Override;
        public string Download = "<?xml version=\"1.0\"?><timedtext format=\"3\"></timedtext>";
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage r, CancellationToken ct)
        {
            string url = r.RequestUri!.ToString(), body = r.Content == null ? "" : await r.Content.ReadAsStringAsync(ct);
            lock (Calls) Calls.Add((r.Method.Method, url, body, r.Headers.Authorization?.ToString() ?? ""));
            var (code, text) = Override?.Invoke(r.Method.Method, url) ?? (200, Answer(r.Method.Method, url));
            return new HttpResponseMessage((HttpStatusCode)code) { Content = new StringContent(text) };
        }
        private string Answer(string method, string url) => url switch
        {
            _ when url.EndsWith("/token") => """{"access_token":"AT","refresh_token":"RT","expires_in":3600,"scope":"https://www.googleapis.com/auth/youtube.force-ssl"}""",
            _ when url.Contains("/channels?") => """{"items":[{"id":"UC1","snippet":{"title":"Canal"},"contentDetails":{"relatedPlaylists":{"uploads":"UU1"}}}]}""",
            _ when url.Contains("/playlistItems?") => """{"items":[{"snippet":{"title":"Vídeo","resourceId":{"videoId":"abcdefghijk"}},"status":{"privacyStatus":"public"}}],"nextPageToken":"P2"}""",
            _ when url.Contains("/videos?") => """{"items":[{"snippet":{"title":"De outro","channelId":"UC9","channelTitle":"Outro"}}]}""",
            _ when url.Contains("captions?part=snippet&videoId") => """{"items":[{"id":"T1","snippet":{"language":"pt-BR","name":"","isDraft":false,"trackKind":"standard","status":"serving"}},{"id":"T2","snippet":{"language":"pt","trackKind":"ASR","status":"serving"}}]}""",
            _ when method == "POST" => """{"id":"NEW"}""",
            _ when method == "GET" => Download,
            _ => "",
        };
    }
    private sealed class Shell : IYouTubeShell
    {
        public string? File; public readonly List<string> Urls = new(); public string? Revealed;
        public string? PickFile(string kind) => File;
        public string? PickSave(string suggested) => null;
        public void OpenUrl(string url) => Urls.Add(url);
        public void Reveal(string file) => Revealed = file;
    }

    private readonly string _dir = Path.Combine(Path.GetTempPath(), "tensho-yt-" + Guid.NewGuid().ToString("N"));
    private readonly FakeGoogle _g = new();
    private readonly Shell _shell = new();
    private readonly string? _old = Environment.GetEnvironmentVariable("TENSHO_SETTINGS_DIR");
    private string StoreFile => Path.Combine(_dir, "a.bin");

    public YouTubeTests()
    {
        Directory.CreateDirectory(_dir);
        Environment.SetEnvironmentVariable("TENSHO_SETTINGS_DIR", _dir);
    }
    public void Dispose()
    {
        Environment.SetEnvironmentVariable("TENSHO_SETTINGS_DIR", _old);
        try { Directory.Delete(_dir, true); } catch { }
    }

    private YouTubeManager Make(bool linked = true, Action<string>? browser = null)
    {
        var store = new YouTubeStore(StoreFile);
        store.SetClient(new OAuthClient("CID", "SEC"));
        if (linked) store.Put(new LinkedChannel { Id = "UC1", Title = "Canal", Uploads = "UU1", RefreshToken = "SEGREDO-RT" });
        string ass = Path.Combine(_dir, "letra.ass");
        File.WriteAllText(ass, "[Script Info]\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 1080\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,Roboto,60,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,0,2,10,10,10,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,Olá\n");
        return new YouTubeManager(store, new HttpClient(_g), _shell, true, browser) { AssPath = ass };
    }
    private static JsonObject Op(string op, params (string, JsonNode)[] a)
    {
        var o = new JsonObject { ["op"] = op, ["channel"] = "UC1", ["video"] = "abcdefghijk" };
        foreach (var (k, v) in a) o[k] = v;
        return o;
    }

    [Theory]
    [InlineData("https://www.youtube.com/watch?v=abcdefghijk&t=3s", "abcdefghijk")]
    [InlineData("https://youtu.be/abc-efg_ijk?si=1", "abc-efg_ijk")]
    [InlineData("https://studio.youtube.com/video/abcdefghijk/edit", "abcdefghijk")]
    [InlineData("https://youtube.com/shorts/abcdefghijk", "abcdefghijk")]
    [InlineData("abcdefghijk", "abcdefghijk")]
    [InlineData("https://example.com/watch", null)]
    public void VideoLinks(string text, string? id) => Assert.Equal(id, YouTubeManager.VideoId(text));

    [Fact]
    public void ClientFileAndPkce()
    {
        Assert.Equal(new OAuthClient("x", "y"), OAuthClient.Parse("""{"installed":{"client_id":"x","client_secret":"y"}}"""));
        Assert.Null(OAuthClient.Parse("""{"web":{"client_id":"x"}}"""));
        Assert.Null(OAuthClient.Parse("nada"));
        Assert.Equal("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM", GoogleAuth.Challenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"));   // RFC 7636
    }

    [Fact]
    public async Task SignInThroughLoopback()
    {
        string auth = "";
        var m = Make(false, url =>
        {
            auth = url;
            _ = Task.Run(async () =>
            {
                var q = GoogleAuth.Query("GET /?" + url.Split('?')[1] + " HTTP/1.1");
                int port = new Uri(q["redirect_uri"]).Port;
                async Task Hit(string path)
                {
                    using var c = new TcpClient();
                    await c.ConnectAsync(IPAddress.Loopback, port);
                    await c.GetStream().WriteAsync(Encoding.ASCII.GetBytes($"GET {path} HTTP/1.1\r\n\r\n"));
                    await new StreamReader(c.GetStream()).ReadToEndAsync();
                }
                await Hit("/favicon.ico");
                await Hit("/?code=falso&state=outro");      // resposta forjada: ignorada
                await Hit("/?code=C%2F1&state=" + q["state"]);
            });
        });
        var s = await m.RunAsync(Op("signIn"));
        Assert.Equal("UC1", s["added"]!.GetValue<string>());
        Assert.Contains("code_challenge_method=S256", auth);
        Assert.Contains(_g.Calls, c => c.Url.EndsWith("/token") && c.Body.Contains("code=C%2F1") && c.Body.Contains("code_verifier="));
        // o arquivo salvo não traz o token legível
        Assert.DoesNotContain("RefreshToken", Encoding.Latin1.GetString(File.ReadAllBytes(StoreFile)));
        Assert.Equal("RT", new YouTubeStore(StoreFile).Find("UC1")!.RefreshToken);
    }

    [Fact]
    public async Task ListsAndUploadsYtt()
    {
        var m = Make();
        var v = await m.RunAsync(Op("videos"));
        Assert.Equal("P2", v["next"]!.GetValue<string>());
        var t = (await m.RunAsync(Op("tracks")))["tracks"]!.AsArray();
        Assert.True(t[1]!["auto"]!.GetValue<bool>());
        await m.RunAsync(Op("add", ("lang", "en"), ("name", "Inglês"), ("draft", true)));
        var up = _g.Calls.Last();
        Assert.Equal("POST", up.Method);
        Assert.Contains("\"isDraft\":true", up.Body);
        Assert.Contains("<timedtext", up.Body);
        Assert.Equal("Bearer AT", up.Auth);
        Assert.Equal(1 + 50 + 400, m.State()["quota"]!.GetValue<int>());
        Assert.False((await m.RunAsync(Op("video", ("link", "https://youtu.be/abcdefghijk"))))["mine"]!.GetValue<bool>());
    }

    [Fact]
    public async Task RenameUploadsBeforeDeletingAndStopsWithoutStyles()
    {
        var m = Make();
        await m.RunAsync(Op("rename", ("track", "T1"), ("lang", "es"), ("name", "")));
        Assert.Equal(new[] { "GET", "POST", "DELETE" }, _g.Calls.Where(c => c.Url.Contains("captions")).Select(c => c.Method));

        _g.Calls.Clear();
        _g.Download = "0:00:01.000,0:00:02.000\nOlá";
        Assert.True((await m.RunAsync(Op("rename", ("track", "T1"), ("lang", "es"), ("name", ""))))["unstyled"]!.GetValue<bool>());
        Assert.DoesNotContain(_g.Calls, c => c.Method is "DELETE" || c.Url.Contains("/upload/"));

        // o envio falhou: a antiga fica
        _g.Calls.Clear();
        _g.Override = (me, u) => u.Contains("/upload/") ? (409, """{"error":{"message":"x","errors":[{"reason":"captionExists"}]}}""") : null;
        var e = await Assert.ThrowsAsync<YouTubeException>(() => m.RunAsync(Op("rename", ("track", "T1"), ("lang", "es"), ("name", ""), ("force", true))));
        Assert.Equal("exists", e.Code);
        Assert.DoesNotContain(_g.Calls, c => c.Method == "DELETE");
    }

    [Fact]
    public async Task RenewsTokenOnceAndExplainsErrors()
    {
        var m = Make();
        int hits = 0;
        _g.Override = (_, u) => u.Contains("playlistItems") && hits++ == 0 ? (401, "{}") : null;
        await m.RunAsync(Op("videos"));
        Assert.Equal(2, _g.Calls.Count(c => c.Url.EndsWith("/token")));
        _g.Override = (_, u) => u.Contains("captions") ? (403, """{"error":{"message":"q","errors":[{"reason":"quotaExceeded"}]}}""") : null;
        Assert.Equal("quota", (await Assert.ThrowsAsync<YouTubeException>(() => m.RunAsync(Op("tracks")))).Code);
        _g.Override = (_, u) => u.EndsWith("/token") ? (400, """{"error":"invalid_grant"}""") : (401, "{}");
        Assert.Equal("expired", (await Assert.ThrowsAsync<YouTubeException>(() => m.RunAsync(Op("tracks")))).Code);
    }

    [Fact]
    public async Task PrivateVideoOfAnotherChannelStillGoesToStudio()
    {
        var m = Make();
        _g.Override = (_, u) => u.Contains("/videos?") ? (200, """{"items":[]}""") : null;
        var v = await m.RunAsync(Op("video", ("link", "https://studio.youtube.com/video/abcdefghijk/edit")));
        Assert.Equal("abcdefghijk", v["id"]!.GetValue<string>());
        Assert.False(v["mine"]!.GetValue<bool>());
    }

    [Theory]
    [InlineData("https://www.youtube.com/@ZeinRaps/videos", "forHandle=%40ZeinRaps")]
    [InlineData("@Zein.Raps", "forHandle=%40Zein.Raps")]
    [InlineData("https://youtube.com/channel/UCabcdefghijklmnopqrstuv?x=1", "id=UCabcdefghijklmnopqrstuv")]
    [InlineData("https://studio.youtube.com/channel/UCabcdefghijklmnopqrstuv/videos", "id=UCabcdefghijklmnopqrstuv")]
    [InlineData("https://www.youtube.com/user/antigo", "forUsername=antigo")]
    [InlineData("https://youtu.be/abcdefghijk", null)]
    public void ChannelLinks(string text, string? filter) => Assert.Equal(filter, YouTubeManager.ChannelFilter(text));

    [Fact]
    public async Task GuestChannelListsVideosAndKeepsSavedOnes()
    {
        var m = Make();
        _g.Override = (_, u) => u.Contains("/channels?") ? (200, """{"items":[{"id":"UC9","snippet":{"title":"Artista"},"contentDetails":{"relatedPlaylists":{"uploads":"UU9"}}}]}""") : null;
        var s = await m.RunAsync(Op("addGuest", ("link", "https://youtu.be/abcdefghijk")));   // pelo link de um vídeo dele
        Assert.Equal("UC9", s["added"]!.GetValue<string>());
        Assert.Contains(_g.Calls, c => c.Url.EndsWith("&id=UC9"));
        Assert.True(s["channels"]!.AsArray()[1]!["guest"]!.GetValue<bool>());

        await m.RunAsync(Op("saveVideo", ("channel", "UC9"), ("video", "privado_123"), ("title", "Rap novo")));
        m = new YouTubeManager(new YouTubeStore(StoreFile), new HttpClient(_g), _shell, true);   // reabriu a janela
        var v = (await m.RunAsync(Op("videos", ("channel", "UC9"))))["videos"]!.AsArray();
        Assert.Equal(new[] { "Rap novo", "Vídeo" }, v.Select(x => x!["title"]!.GetValue<string>()));
        Assert.Contains(_g.Calls, c => c.Url.Contains("playlistId=UU9") && c.Auth == "Bearer AT");
        Assert.Single((await m.RunAsync(Op("videos", ("channel", "UC9"), ("page", "P2"))))["videos"]!.AsArray());
        Assert.False((await m.RunAsync(Op("video", ("channel", "UC9"), ("link", "abcdefghijk"))))["mine"]!.GetValue<bool>());

        // escrever pela API num canal de convidado nunca acontece
        await Assert.ThrowsAsync<YouTubeException>(() => m.RunAsync(Op("add", ("channel", "UC9"), ("lang", "en"), ("name", ""))));
        await m.RunAsync(Op("saveVideo", ("channel", "UC9"), ("video", "privado_123")));
        Assert.Single((await m.RunAsync(Op("videos", ("channel", "UC9"))))["videos"]!.AsArray());
        Assert.Single((await m.RunAsync(Op("removeGuest", ("channel", "UC9"))))["channels"]!.AsArray());
    }

    [Fact]
    public async Task OpensTheVideoOnYouTube()
    {
        var m = Make();
        await m.RunAsync(Op("watch"));
        Assert.Equal("https://www.youtube.com/watch?v=abcdefghijk", Assert.Single(_shell.Urls));
        await Assert.ThrowsAsync<YouTubeException>(() => m.RunAsync(new JsonObject { ["op"] = "watch", ["video"] = "x&list=1" }));
    }

    /// <summary>Cifra como o servidor (neon/functions/youtube.mjs): RSA-OAEP + AES-GCM, com o id do pedido autenticado.</summary>
    private static string Seal(string spki, string id, string text)
    {
        using var rsa = System.Security.Cryptography.RSA.Create();
        rsa.ImportSubjectPublicKeyInfo(Convert.FromBase64String(spki), out _);
        byte[] key = new byte[32], iv = new byte[12], plain = Encoding.UTF8.GetBytes(text), enc = new byte[plain.Length], tag = new byte[16];
        Random.Shared.NextBytes(key);
        using var aes = new System.Security.Cryptography.AesGcm(key, 16);
        aes.Encrypt(iv, plain, enc, tag, Encoding.ASCII.GetBytes(id));
        return string.Join(".", new[] { rsa.Encrypt(key, System.Security.Cryptography.RSAEncryptionPadding.OaepSHA256), iv, enc.Concat(tag).ToArray() }.Select(Convert.ToBase64String));
    }

    [Fact]
    public async Task ApprovalLinkBringsTheChannel()
    {
        var m = Make();
        string? sealedText = null;
        _g.Override = (_, u) => u switch
        {
            _ when u.EndsWith("/youtube/request") => (200, """{"id":"PEDIDO","secret":"S","expires":"2030-01-01T00:00:00.000Z"}"""),
            _ when u.EndsWith("/youtube/claim") => (200, new JsonObject { ["sealed"] = sealedText }.ToJsonString()),
            _ when u.EndsWith("/youtube/close") => (200, "{}"),
            _ when u.EndsWith("/youtube/token") => (200, """{"access_token":"AT-ARTISTA","expires_in":3600}"""),
            _ when u.Contains("/channels?") => (200, """{"items":[{"id":"UC9","snippet":{"title":"Artista"},"contentDetails":{"relatedPlaylists":{"uploads":"UU9"}}}]}"""),
            _ => null,
        };
        await m.RunAsync(Op("addGuest", ("link", "@artista")));
        var s = await m.RunAsync(Op("askApproval", ("label", "Artista")));
        Assert.Equal(ApprovalLinks.Page + "#PEDIDO", s["requests"]![0]!["link"]!.GetValue<string>());
        var body = JsonNode.Parse(_g.Calls.Last(c => c.Url.EndsWith("/youtube/request")).Body)!;
        Assert.Equal("AT", body["access_token"]!.GetValue<string>());

        s = await m.RunAsync(Op("checkApprovals"));   // ninguém aprovou ainda
        Assert.Single(s["requests"]!.AsArray());
        Assert.Empty(s["approved"]!.AsArray());

        sealedText = Seal(body["public_key"]!.GetValue<string>(), "PEDIDO", "RT-ARTISTA");
        m = new YouTubeManager(new YouTubeStore(StoreFile), new HttpClient(_g), _shell, true);   // reabriu a janela
        s = await m.RunAsync(Op("checkApprovals"));
        Assert.Empty(s["requests"]!.AsArray());
        Assert.Equal("Artista", s["approved"]![0]!["title"]!.GetValue<string>());
        var ch = Assert.Single(s["channels"]!.AsArray(), c => c!["id"]!.GetValue<string>() == "UC9")!;   // deixou de ser convidado
        Assert.True(ch["approved"]!.GetValue<bool>());
        Assert.Null(ch["guest"]);
        Assert.Contains(_g.Calls, c => c.Url.EndsWith("/youtube/close"));

        // dali em diante usa a autorização do artista, renovada pelo servidor e nunca com o cliente do app
        _g.Calls.Clear();
        await m.RunAsync(Op("tracks", ("channel", "UC9")));
        Assert.Contains("RT-ARTISTA", _g.Calls.Single(c => c.Url.EndsWith("/token")).Body);
        Assert.Contains(_g.Calls, c => c.Url.Contains("/captions?") && c.Auth == "Bearer AT-ARTISTA");
        Assert.DoesNotContain("RT-ARTISTA", Encoding.UTF8.GetString(File.ReadAllBytes(StoreFile)));

        // trocar o cliente do Google não derruba um canal aprovado
        var store = new YouTubeStore(StoreFile);
        store.SetClient(new OAuthClient("OUTRO", ""));
        Assert.Equal("UC9", Assert.Single(store.Channels).Id);
    }

    [Theory]
    [InlineData(404, "{\"error\":\"gone\"}", 0)]
    [InlineData(502, "{\"error\":\"google_down\"}", 1)]
    [InlineData(200, "{\"sealed\":\"AAAA.BBBB.CCCC\"}", 1)]
    public async Task ApprovalProblems(int status, string answer, int left)
    {
        var m = Make();
        int n = 0;
        _g.Override = (_, u) => u.EndsWith("/youtube/request") ? (200, $$"""{"id":"{{(n++ == 0 ? "ANTIGO" : "P")}}","secret":"S","expires":"2030-01-01T00:00:00.000Z"}""") : u.EndsWith("/youtube/claim") ? (status, answer) : null;
        await m.RunAsync(Op("askApproval", ("label", "X")));
        Assert.Equal(left, (await m.RunAsync(Op("checkApprovals")))["requests"]!.AsArray().Count);
        await m.RunAsync(Op("askApproval", ("label", "Y")));   // cancelar: some daqui e do servidor
        var s = await m.RunAsync(Op("cancelApproval", ("request", "P")));
        Assert.Equal(left, s["requests"]!.AsArray().Count);
        Assert.Contains(_g.Calls, c => c.Url.EndsWith("/youtube/close"));
    }

    [Fact]
    public async Task ApprovalNeedsOwnChannelAndServer()
    {
        var e = await Assert.ThrowsAsync<YouTubeException>(() => Make(false).RunAsync(Op("askApproval", ("label", ""))));
        Assert.Equal("own_channel", e.Code);
        var m = Make();
        _g.Override = (_, u) => u.EndsWith("/youtube/request") ? (404, "Route not found") : null;   // servidor antigo, sem as rotas
        Assert.Equal("approval_off", (await Assert.ThrowsAsync<YouTubeException>(() => m.RunAsync(Op("askApproval", ("label", ""))))).Code);
    }

    /// <summary>Contra o servidor de verdade rodando neste computador (TENSHO_APPROVAL_TEST=http://127.0.0.1:porta); sem a variável, não faz nada.</summary>
    [Fact]
    public async Task ApprovalAgainstLocalServer()
    {
        if (Environment.GetEnvironmentVariable("TENSHO_APPROVAL_TEST") is not { Length: > 0 } server) return;
        var store = new YouTubeStore(StoreFile);
        store.SetClient(new OAuthClient("CID", ""));
        store.Put(new LinkedChannel { Id = "UC1", Title = "Canal", RefreshToken = "RT-LEGENDISTA" });
        using var http = new HttpClient(new ToLocal(server));
        var m = new YouTubeManager(store, http, _shell, true, null, server);
        var s = await m.RunAsync(Op("askApproval", ("label", "Artista")));
        await http.PostAsync(server + "/teste/link", new StringContent(s["asked"]!.GetValue<string>()));   // o navegador do teste aprova
        for (int i = 0; i < 60 && s["requests"]!.AsArray().Count > 0; i++) { await Task.Delay(500); s = await m.RunAsync(Op("checkApprovals")); }
        Assert.Equal("Artista de Teste", s["approved"]![0]!["title"]!.GetValue<string>());
        Assert.True(store.Find("UCartista")!.Approved);
        Assert.Equal("RT-ARTISTA", store.Find("UCartista")!.RefreshToken);
    }
    /// <summary>Manda para o servidor local também o que iria para o Google.</summary>
    private sealed class ToLocal(string server) : DelegatingHandler(new HttpClientHandler())
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage r, CancellationToken ct)
        {
            if (r.RequestUri!.Host.EndsWith("googleapis.com")) r.RequestUri = new Uri(server + "/google" + r.RequestUri.PathAndQuery);
            return base.SendAsync(r, ct);
        }
    }

    [Fact]
    public async Task StudioRouteConvertsAndOpens()
    {
        var m = Make();
        await m.RunAsync(Op("studio"));
        Assert.Contains("<timedtext", File.ReadAllText(_shell.Revealed!));
        Assert.Equal("https://studio.youtube.com/video/abcdefghijk/translations", Assert.Single(_shell.Urls));
    }
}
