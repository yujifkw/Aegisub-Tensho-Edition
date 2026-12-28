using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace TenshoEdition.Companion.YouTube;

/// <summary>As chamadas da YouTube Data API v3 que o gerenciador usa, com o custo de cota de cada uma.</summary>
public sealed class YouTubeApi
{
    private const string Api = "https://youtube.googleapis.com/youtube/v3/";
    private const string UploadUrl = "https://youtube.googleapis.com/upload/youtube/v3/captions";
    public const int ListCost = 50, InsertCost = 400, UpdateCost = 450, DownloadCost = 200, DeleteCost = 50;

    private readonly HttpClient _http;
    private readonly Action<int> _spend;
    public YouTubeApi(HttpClient http, Action<int> spend) { _http = http; _spend = spend; }

    /// <summary>Token de acesso; o argumento pede um novo (a API respondeu 401).</summary>
    public delegate Task<string> TokenSource(bool renew);

    private async Task<byte[]> SendAsync(TokenSource token, HttpMethod method, string url, Func<HttpContent>? body, int cost, CancellationToken ct)
    {
        for (int attempt = 0; ; attempt++)
        {
            using var req = new HttpRequestMessage(method, url) { Content = body?.Invoke() };
            req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", await token(attempt > 0));
            HttpResponseMessage res;
            try { res = await _http.SendAsync(req, ct); }
            catch (HttpRequestException e) { throw new YouTubeException("network", e.Message); }
            catch (TaskCanceledException) when (!ct.IsCancellationRequested) { throw new YouTubeException("network", "timeout"); }
            using (res)
            {
                byte[] bytes = await res.Content.ReadAsByteArrayAsync(ct);
                if (res.StatusCode == HttpStatusCode.Unauthorized && attempt == 0) continue;
                _spend(cost);
                if (res.IsSuccessStatusCode) return bytes;
                throw Error((int)res.StatusCode, Encoding.UTF8.GetString(bytes));
            }
        }
    }

    internal static YouTubeException Error(int status, string body)
    {
        string reason = "", message = "HTTP " + status;
        try
        {
            var e = JsonNode.Parse(body)?["error"];
            message = e?["message"]?.GetValue<string>() ?? message;
            reason = e?["errors"]?[0]?["reason"]?.GetValue<string>() ?? "";
        }
        catch (Exception ex) when (ex is JsonException or InvalidOperationException or ArgumentOutOfRangeException) { }
        string code = reason switch
        {
            "quotaExceeded" or "dailyLimitExceeded" or "rateLimitExceeded" or "userRateLimitExceeded" => "quota",
            "captionExists" => "exists",
            "accessNotConfigured" => "api_off",
            "youtubeSignupRequired" => "no_channel",
            _ => status switch { 401 => "expired", 403 => "forbidden", 404 => "not_found", 409 => "exists", _ => "api" },
        };
        return new YouTubeException(code, message);
    }

    private async Task<JsonNode> GetAsync(TokenSource t, string path, int cost, CancellationToken ct) =>
        JsonNode.Parse(await SendAsync(t, HttpMethod.Get, Api + path, null, cost, ct)) ?? throw new YouTubeException("api");

    private static string Esc(string s) => Uri.EscapeDataString(s);

    public async Task<LinkedChannel> MyChannelAsync(TokenSource t, CancellationToken ct) =>
        await ChannelAsync(t, "mine=true", ct) ?? throw new YouTubeException("no_channel");

    /// <summary>Dados públicos de um canal. <paramref name="filter"/>: "mine=true", "id=...", "forHandle=..." ou "forUsername=...".</summary>
    public async Task<LinkedChannel?> ChannelAsync(TokenSource t, string filter, CancellationToken ct)
    {
        var item = (await GetAsync(t, "channels?part=snippet,contentDetails&" + filter, 1, ct))["items"]?.AsArray().FirstOrDefault();
        if (item == null) return null;
        return new LinkedChannel
        {
            Id = item["id"]!.GetValue<string>(),
            Title = item["snippet"]?["title"]?.GetValue<string>() ?? "",
            Thumb = item["snippet"]?["thumbnails"]?["default"]?["url"]?.GetValue<string>() ?? "",
            Uploads = item["contentDetails"]?["relatedPlaylists"]?["uploads"]?.GetValue<string>() ?? "",
        };
    }

    public async Task<JsonObject> UploadsAsync(TokenSource t, string playlist, string? page, CancellationToken ct)
    {
        JsonNode o;
        try
        {
            o = await GetAsync(t, $"playlistItems?part=snippet,status&maxResults=50&playlistId={Esc(playlist)}" + (string.IsNullOrEmpty(page) ? "" : "&pageToken=" + Esc(page)), 1, ct);
        }
        catch (YouTubeException e) when (e.Code == "not_found") { return new JsonObject { ["videos"] = new JsonArray(), ["next"] = null }; }   // canal sem vídeos
        var list = new JsonArray();
        foreach (var it in o["items"]?.AsArray() ?? new JsonArray())
            list.Add(new JsonObject
            {
                ["id"] = it!["snippet"]?["resourceId"]?["videoId"]?.GetValue<string>(),
                ["title"] = it["snippet"]?["title"]?.GetValue<string>(),
                ["date"] = it["snippet"]?["publishedAt"]?.GetValue<string>(),
                ["thumb"] = it["snippet"]?["thumbnails"]?["medium"]?["url"]?.GetValue<string>(),
                ["privacy"] = it["status"]?["privacyStatus"]?.GetValue<string>(),
            });
        return new JsonObject { ["videos"] = list, ["next"] = o["nextPageToken"]?.GetValue<string>() };
    }

    public async Task<JsonObject> VideoAsync(TokenSource t, string id, CancellationToken ct)
    {
        var it = (await GetAsync(t, "videos?part=snippet,status&id=" + Esc(id), 1, ct))["items"]?.AsArray().FirstOrDefault() ?? throw new YouTubeException("not_found");
        return new JsonObject
        {
            ["id"] = id,
            ["title"] = it["snippet"]?["title"]?.GetValue<string>(),
            ["date"] = it["snippet"]?["publishedAt"]?.GetValue<string>(),
            ["thumb"] = it["snippet"]?["thumbnails"]?["medium"]?["url"]?.GetValue<string>(),
            ["privacy"] = it["status"]?["privacyStatus"]?.GetValue<string>(),
            ["channelId"] = it["snippet"]?["channelId"]?.GetValue<string>(),
            ["channel"] = it["snippet"]?["channelTitle"]?.GetValue<string>(),
        };
    }

    public async Task<JsonArray> TracksAsync(TokenSource t, string video, CancellationToken ct)
    {
        var o = await GetAsync(t, "captions?part=snippet&videoId=" + Esc(video), ListCost, ct);
        var list = new JsonArray();
        foreach (var it in o["items"]?.AsArray() ?? new JsonArray())
        {
            var s = it!["snippet"];
            list.Add(new JsonObject
            {
                ["id"] = it["id"]?.GetValue<string>(),
                ["lang"] = s?["language"]?.GetValue<string>() ?? "",
                ["name"] = s?["name"]?.GetValue<string>() ?? "",
                ["draft"] = s?["isDraft"]?.GetValue<bool>() ?? false,
                ["auto"] = string.Equals(s?["trackKind"]?.GetValue<string>(), "asr", StringComparison.OrdinalIgnoreCase),
                ["status"] = s?["status"]?.GetValue<string>() ?? "",
                ["reason"] = s?["failureReason"]?.GetValue<string>() ?? "",
                ["updated"] = s?["lastUpdated"]?.GetValue<string>() ?? "",
            });
        }
        return list;
    }

    private static HttpContent Multipart(JsonObject meta, byte[] file)
    {
        var m = new MultipartContent("related") { new StringContent(meta.ToJsonString(), Encoding.UTF8, "application/json") };
        var f = new ByteArrayContent(file);
        f.Headers.ContentType = new MediaTypeHeaderValue("application/octet-stream");
        m.Add(f);
        return m;
    }

    public async Task<string> InsertAsync(TokenSource t, string video, string lang, string name, bool draft, byte[] file, CancellationToken ct)
    {
        var meta = new JsonObject { ["snippet"] = new JsonObject { ["videoId"] = video, ["language"] = lang, ["name"] = name, ["isDraft"] = draft } };
        var o = JsonNode.Parse(await SendAsync(t, HttpMethod.Post, UploadUrl + "?uploadType=multipart&part=snippet", () => Multipart(meta, file), InsertCost, ct));
        return o?["id"]?.GetValue<string>() ?? throw new YouTubeException("api");
    }

    /// <summary>Troca o arquivo da faixa, mantendo idioma, nome e estado.</summary>
    public Task ReplaceAsync(TokenSource t, string track, byte[] file, CancellationToken ct) =>
        SendAsync(t, HttpMethod.Put, UploadUrl + "?uploadType=multipart&part=id", () => Multipart(new JsonObject { ["id"] = track }, file), UpdateCost, ct);

    public Task SetDraftAsync(TokenSource t, string track, bool draft, CancellationToken ct) =>
        SendAsync(t, HttpMethod.Put, Api + "captions?part=snippet", () => new StringContent(
            new JsonObject { ["id"] = track, ["snippet"] = new JsonObject { ["isDraft"] = draft } }.ToJsonString(), Encoding.UTF8, "application/json"), UpdateCost, ct);

    /// <summary>O arquivo da faixa no formato em que foi enviado.</summary>
    public Task<byte[]> DownloadAsync(TokenSource t, string track, CancellationToken ct) =>
        SendAsync(t, HttpMethod.Get, Api + "captions/" + Esc(track), null, DownloadCost, ct);

    public Task DeleteAsync(TokenSource t, string track, CancellationToken ct) =>
        SendAsync(t, HttpMethod.Delete, Api + "captions?id=" + Esc(track), null, DeleteCost, ct);
}
