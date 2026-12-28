using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace TenshoEdition.Companion.YouTube;

/// <summary>Um link de aprovação esperando o dono do canal. A chave privada só existe aqui (accounts.bin, cifrado).</summary>
public sealed class ApprovalRequest
{
    public string Id { get; set; } = "";
    public string Secret { get; set; } = "";
    public string Key { get; set; } = "";       // PKCS#8 em base64
    public string Label { get; set; } = "";     // nome que o usuário deu, só para ele
    public DateTime Expires { get; set; }
}

/// <summary>
/// Links de aprovação (servidor: neon/functions/youtube.mjs no Backend). O dono do canal aprova no navegador dele e a autorização
/// chega cifrada para este app. Ela pertence ao cliente "Aplicativo da Web", cujo segredo só o servidor tem: por isso a renovação passa por ele.
/// </summary>
public sealed class ApprovalLinks
{
    public const string DefaultServer = "https://br-spring-union-bbz3rvx2-tenshoauth.compute.c-15.us-east-1.aws.neon.tech";
    public const string Page = "https://yujifkw.github.io/aegisub/approve/";
    private readonly HttpClient _http;
    private readonly string _server;

    public ApprovalLinks(HttpClient http, string? server = null) { _http = http; _server = server ?? DefaultServer; }

    public static string Link(ApprovalRequest r) => Page + "#" + r.Id;

    /// <summary>Cria o pedido. O token identifica o canal de quem pede: é o que o artista vê na página.</summary>
    public async Task<ApprovalRequest> CreateAsync(string accessToken, string label, CancellationToken ct)
    {
        using var rsa = RSA.Create(3072);
        var o = await PostAsync("request", new() { ["access_token"] = accessToken, ["public_key"] = Convert.ToBase64String(rsa.ExportSubjectPublicKeyInfo()) }, ct);
        return new ApprovalRequest
        {
            Id = o["id"]!.GetValue<string>(), Secret = o["secret"]!.GetValue<string>(), Label = label,
            Key = Convert.ToBase64String(rsa.ExportPkcs8PrivateKey()), Expires = o["expires"]!.GetValue<DateTime>().ToUniversalTime(),
        };
    }

    /// <summary>A autorização do canal aprovado; null enquanto ninguém aprovou.</summary>
    public async Task<string?> ClaimAsync(ApprovalRequest r, CancellationToken ct)
    {
        var o = await PostAsync("claim", new() { ["id"] = r.Id, ["secret"] = r.Secret }, ct);
        return o["sealed"]?.GetValue<string>() is { } s ? Open(r, s) : null;
    }

    public Task CloseAsync(ApprovalRequest r, CancellationToken ct) => PostAsync("close", new() { ["id"] = r.Id, ["secret"] = r.Secret }, ct);

    public async Task<JsonNode> RenewAsync(string refreshToken, CancellationToken ct) => await PostAsync("token", new() { ["refresh_token"] = refreshToken }, ct);

    private static string Open(ApprovalRequest r, string sealedText)
    {
        try
        {
            var p = sealedText.Split('.').Select(Convert.FromBase64String).ToArray();
            using var rsa = RSA.Create();
            rsa.ImportPkcs8PrivateKey(Convert.FromBase64String(r.Key), out _);
            using var aes = new AesGcm(rsa.Decrypt(p[0], RSAEncryptionPadding.OaepSHA256), 16);
            byte[] plain = new byte[p[2].Length - 16];
            aes.Decrypt(p[1], p[2].AsSpan(0, plain.Length), p[2].AsSpan(plain.Length), plain, Encoding.ASCII.GetBytes(r.Id));
            return Encoding.UTF8.GetString(plain);
        }
        catch (Exception e) when (e is CryptographicException or FormatException or ArgumentException or IndexOutOfRangeException or OverflowException)
        {
            throw new YouTubeException("approval", e.GetType().Name);
        }
    }

    private async Task<JsonNode> PostAsync(string path, JsonObject body, CancellationToken ct)
    {
        JsonNode? o = null;
        int status;
        try
        {
            using var content = new StringContent(body.ToJsonString(), Encoding.UTF8, "application/json");
            using var res = await _http.PostAsync($"{_server}/youtube/{path}", content, ct);
            status = (int)res.StatusCode;
            try { o = JsonNode.Parse(await res.Content.ReadAsStringAsync(ct)); } catch (JsonException) { }
            if (res.IsSuccessStatusCode && o is JsonObject) return o;
        }
        catch (Exception e) when (e is HttpRequestException || e is TaskCanceledException && !ct.IsCancellationRequested)
        {
            throw new YouTubeException("approval_down", e.GetType().Name);
        }
        string err = (o as JsonObject)?["error"]?.ToString() ?? "HTTP " + status;
        throw new YouTubeException(err switch
        {
            "gone" => "approval_gone", "too_many" => "approval_many", "invalid_grant" => "expired", "quota" => "quota", "no_channel" => "no_channel",
            // servidor ainda sem as rotas ou sem o cliente do Google
            "not_configured" or "not_found" or "HTTP 404" => "approval_off",
            "google_down" or "server" => "approval_down",
            _ => "approval",
        }, err);
    }
}
