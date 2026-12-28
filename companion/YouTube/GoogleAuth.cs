using System.Diagnostics;
using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json.Nodes;

namespace TenshoEdition.Companion.YouTube;

/// <summary>Erro que a janela sabe explicar. <see cref="Code"/> vira a mensagem no idioma da pessoa; Message é o detalhe.</summary>
public sealed class YouTubeException : Exception
{
    public string Code { get; }
    public YouTubeException(string code, string detail = "") : base(detail) => Code = code;
}

/// <summary>
/// Login do Google para app de computador: o navegador padrão abre a página do Google e a resposta volta para
/// http://127.0.0.1:porta (PKCE). A senha nunca passa por aqui. Escopo único: youtube.force-ssl (legendas e lista de vídeos).
/// </summary>
public sealed class GoogleAuth
{
    public const string Scope = "https://www.googleapis.com/auth/youtube.force-ssl";
    private readonly HttpClient _http;
    private readonly Action<string> _open;
    private readonly ApprovalLinks _links;
    private readonly Dictionary<string, (string Token, DateTime Until)> _access = new();
    private readonly SemaphoreSlim _refreshGate = new(1, 1);

    public GoogleAuth(HttpClient http, Action<string>? openBrowser = null, ApprovalLinks? links = null)
    {
        _links = links ?? new ApprovalLinks(http);
        _http = http;
        _open = openBrowser ?? (url => Process.Start(new ProcessStartInfo(url) { UseShellExecute = true })?.Dispose());
    }

    public static string Base64Url(byte[] b) => Convert.ToBase64String(b).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    public static string Challenge(string verifier) => Base64Url(SHA256.HashData(Encoding.ASCII.GetBytes(verifier)));

    public static string AuthUrl(OAuthClient client, string redirect, string state, string verifier) =>
        "https://accounts.google.com/o/oauth2/v2/auth?" + Form(new()
        {
            ["client_id"] = client.Id, ["redirect_uri"] = redirect, ["response_type"] = "code", ["scope"] = Scope,
            ["state"] = state, ["code_challenge"] = Challenge(verifier), ["code_challenge_method"] = "S256",
            ["access_type"] = "offline", ["prompt"] = "select_account consent",
        });

    private static string Form(Dictionary<string, string> d) =>
        string.Join("&", d.Select(p => Uri.EscapeDataString(p.Key) + "=" + Uri.EscapeDataString(p.Value)));

    /// <summary>Abre o navegador e espera a pessoa autorizar. Devolve os tokens (acesso, atualização).</summary>
    public async Task<(string Access, string Refresh)> SignInAsync(OAuthClient client, string donePage, CancellationToken ct)
    {
        var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        try
        {
            string redirect = $"http://127.0.0.1:{((IPEndPoint)listener.LocalEndpoint).Port}";
            string state = Base64Url(RandomNumberGenerator.GetBytes(24)), verifier = Base64Url(RandomNumberGenerator.GetBytes(48));
            _open(AuthUrl(client, redirect, state, verifier));
            string code = await WaitCodeAsync(listener, state, donePage, ct);

            var form = new Dictionary<string, string>
            {
                ["client_id"] = client.Id, ["code"] = code, ["code_verifier"] = verifier,
                ["grant_type"] = "authorization_code", ["redirect_uri"] = redirect,
            };
            if (client.Secret.Length > 0) form["client_secret"] = client.Secret;
            var o = await TokenAsync(form, ct);
            if (!(o["scope"]?.GetValue<string>() ?? Scope).Split(' ').Contains(Scope)) throw new YouTubeException("scope");
            return (o["access_token"]?.GetValue<string>() ?? throw new YouTubeException("auth"),
                    o["refresh_token"]?.GetValue<string>() ?? throw new YouTubeException("auth", "refresh_token"));
        }
        finally { listener.Stop(); }
    }

    private static async Task<string> WaitCodeAsync(TcpListener listener, string state, string donePage, CancellationToken ct)
    {
        while (true)   // o navegador também pede /favicon.ico: ignora o que não for a resposta
        {
            using var c = await listener.AcceptTcpClientAsync(ct);
            using var one = CancellationTokenSource.CreateLinkedTokenSource(ct);
            one.CancelAfter(5000);
            string? line = null;
            var s = c.GetStream();
            try { line = await new StreamReader(s, Encoding.ASCII, false, 1024, true).ReadLineAsync(one.Token); }
            catch (Exception e) when (e is IOException || e is OperationCanceledException && !ct.IsCancellationRequested) { continue; }
            var q = Query(line);
            bool mine = q.GetValueOrDefault("state") == state && (q.ContainsKey("code") || q.ContainsKey("error"));
            byte[] body = Encoding.UTF8.GetBytes(mine ? donePage : "");
            byte[] head = Encoding.ASCII.GetBytes($"HTTP/1.1 {(mine ? "200 OK" : "404 Not Found")}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {body.Length}\r\nConnection: close\r\n\r\n");
            try { await s.WriteAsync(head.Concat(body).ToArray(), one.Token); } catch (Exception e) when (e is IOException or OperationCanceledException) { }
            if (!mine) continue;
            if (q.TryGetValue("error", out var err)) throw new YouTubeException(err == "access_denied" ? "denied" : "auth", err);
            return q["code"];
        }
    }

    internal static Dictionary<string, string> Query(string? requestLine)
    {
        var d = new Dictionary<string, string>();
        string path = requestLine?.Split(' ').ElementAtOrDefault(1) ?? "";
        int at = path.IndexOf('?');
        if (at < 0) return d;
        foreach (var p in path[(at + 1)..].Split('&'))
        {
            int eq = p.IndexOf('=');
            if (eq > 0) d[Uri.UnescapeDataString(p[..eq])] = Uri.UnescapeDataString(p[(eq + 1)..].Replace('+', ' '));
        }
        return d;
    }

    private async Task<JsonNode> TokenAsync(Dictionary<string, string> form, CancellationToken ct)
    {
        using var res = await _http.PostAsync("https://oauth2.googleapis.com/token", new FormUrlEncodedContent(form), ct);
        JsonNode? o = null;
        try { o = JsonNode.Parse(await res.Content.ReadAsStringAsync(ct)); } catch (System.Text.Json.JsonException) { }
        if (res.IsSuccessStatusCode && o != null) return o;
        string err = o?["error"]?.GetValue<string>() ?? "HTTP " + (int)res.StatusCode;
        // invalid_grant: a autorização venceu ou foi retirada na conta Google; é preciso entrar de novo
        throw new YouTubeException(err == "invalid_grant" ? "expired" : "auth", err + " " + (o?["error_description"]?.GetValue<string>() ?? ""));
    }

    /// <summary>Token de acesso do canal, renovado quando falta menos de um minuto.</summary>
    public async Task<string> AccessAsync(OAuthClient? client, LinkedChannel ch, bool force, CancellationToken ct)
    {
        await _refreshGate.WaitAsync(ct);
        try
        {
            if (!force && _access.TryGetValue(ch.Id, out var a) && a.Until > DateTime.UtcNow) return a.Token;
            JsonNode o;
            if (ch.Approved) o = await _links.RenewAsync(ch.RefreshToken, ct);
            else
            {
                if (client == null) throw new YouTubeException("no_client");
                var form = new Dictionary<string, string> { ["client_id"] = client.Id, ["refresh_token"] = ch.RefreshToken, ["grant_type"] = "refresh_token" };
                if (client.Secret.Length > 0) form["client_secret"] = client.Secret;
                o = await TokenAsync(form, ct);
            }
            string token = o["access_token"]!.GetValue<string>();
            _access[ch.Id] = (token, DateTime.UtcNow.AddSeconds((o["expires_in"]?.GetValue<int>() ?? 3600) - 60));
            return token;
        }
        finally { _refreshGate.Release(); }
    }

    /// <summary>Retira a autorização na conta Google (melhor esforço: sem internet, só o que está salvo aqui é apagado).</summary>
    public async Task RevokeAsync(LinkedChannel ch)
    {
        _access.Remove(ch.Id);
        try
        {
            using var _ = await _http.PostAsync("https://oauth2.googleapis.com/revoke",
                new FormUrlEncodedContent(new Dictionary<string, string> { ["token"] = ch.RefreshToken }));
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException) { CompanionLog.Write("revoke: " + e.GetType().Name); }
    }
}
