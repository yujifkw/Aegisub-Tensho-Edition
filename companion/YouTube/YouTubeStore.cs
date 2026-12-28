using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace TenshoEdition.Companion.YouTube;

/// <summary>Cliente OAuth do Google Cloud (tipo "App para computador").</summary>
public sealed record OAuthClient(string Id, string Secret)
{
    /// <summary>Lê o client_secret_*.json baixado do Google Cloud. null se não for de um app para computador.</summary>
    public static OAuthClient? Parse(string json)
    {
        try
        {
            var o = JsonNode.Parse(json)?["installed"];
            string? id = o?["client_id"]?.GetValue<string>();
            return string.IsNullOrWhiteSpace(id) ? null : new OAuthClient(id, o?["client_secret"]?.GetValue<string>() ?? "");
        }
        catch (Exception e) when (e is JsonException or InvalidOperationException) { return null; }
    }
}

/// <summary>Um canal conectado. A autorização do Google vale para o canal escolhido no login, então cada canal tem a sua.</summary>
public sealed class LinkedChannel
{
    public string Id { get; set; } = "";
    public string Title { get; set; } = "";
    public string Thumb { get; set; } = "";
    public string Uploads { get; set; } = "";
    public string RefreshToken { get; set; } = "";
    /// <summary>Liberado pelo dono num link de aprovação: a renovação passa pelo servidor.</summary>
    public bool Approved { get; set; }
}

/// <summary>Vídeo não listado ou privado guardado num canal acompanhado (a API não o lista para convidados).</summary>
public sealed class SavedVideo
{
    public string Id { get; set; } = "";
    public string Title { get; set; } = "";
}

/// <summary>
/// Canal de outra pessoa em que o usuário é convidado (permissões do Studio). A API não diz quais são nem deixa mexer neles, então
/// o usuário adiciona pelo link: os vídeos públicos vêm da API e o envio da legenda passa pelo Studio.
/// </summary>
public sealed class GuestChannel
{
    public string Id { get; set; } = "";
    public string Title { get; set; } = "";
    public string Thumb { get; set; } = "";
    public string Uploads { get; set; } = "";
    public List<SavedVideo> Saved { get; set; } = new();
}

/// <summary>
/// Canais, cliente OAuth e cota usada em %LOCALAPPDATA%\TenshoEdition\youtube\accounts.bin, cifrado com a conta do Windows (DPAPI):
/// copiado para outro computador ou usuário, o arquivo não abre.
/// </summary>
public sealed class YouTubeStore
{
    private sealed class Data
    {
        public string? ClientId { get; set; }
        public string? ClientSecret { get; set; }
        public List<LinkedChannel> Channels { get; set; } = new();
        public List<GuestChannel> Guests { get; set; } = new();
        public List<ApprovalRequest> Requests { get; set; } = new();
        public string QuotaDay { get; set; } = "";
        public int QuotaUsed { get; set; }
    }

    private readonly string _file;
    private readonly Data _data;
    private readonly object _lock = new();

    public static string Dir => Path.Combine(AppPaths.Local, "youtube");

    public YouTubeStore(string? file = null)
    {
        _file = file ?? Path.Combine(Dir, "accounts.bin");
        _data = Load(_file);
    }

    private static Data Load(string file)
    {
        try
        {
            if (File.Exists(file))
                return JsonSerializer.Deserialize<Data>(ProtectedData.Unprotect(File.ReadAllBytes(file), null, DataProtectionScope.CurrentUser)) ?? new Data();
        }
        catch (Exception e) when (e is CryptographicException or JsonException or IOException or UnauthorizedAccessException)
        {
            CompanionLog.Write("contas do YouTube ilegíveis: " + e.GetType().Name);   // nunca o conteúdo
        }
        return new Data();
    }

    private void Save()
    {
        Directory.CreateDirectory(Path.GetDirectoryName(_file)!);
        byte[] bytes = ProtectedData.Protect(JsonSerializer.SerializeToUtf8Bytes(_data), null, DataProtectionScope.CurrentUser);
        string tmp = _file + ".tmp";
        File.WriteAllBytes(tmp, bytes);
        File.Move(tmp, _file, true);
    }

    /// <summary>O cliente importado pelo usuário ou, sem ele, o youtube-client.json que veio ao lado do programa (se houver).</summary>
    public OAuthClient? Client
    {
        get
        {
            lock (_lock)
                if (_data.ClientId is { Length: > 0 } id) return new OAuthClient(id, _data.ClientSecret ?? "");
            string beside = Path.Combine(AppContext.BaseDirectory, "youtube-client.json");
            return File.Exists(beside) ? OAuthClient.Parse(File.ReadAllText(beside)) : null;
        }
    }

    /// <summary>Troca o cliente. As autorizações pertencem ao cliente antigo, então os canais saem junto (os aprovados por link são de outro cliente e ficam).</summary>
    public void SetClient(OAuthClient c)
    {
        lock (_lock)
        {
            if (_data.ClientId != c.Id) _data.Channels.RemoveAll(x => !x.Approved);
            _data.ClientId = c.Id;
            _data.ClientSecret = c.Secret;
            Save();
        }
    }

    public IReadOnlyList<LinkedChannel> Channels { get { lock (_lock) return _data.Channels.ToList(); } }
    public LinkedChannel? Find(string id) { lock (_lock) return _data.Channels.FirstOrDefault(c => c.Id == id); }

    public void Put(LinkedChannel c)
    {
        lock (_lock)
        {
            int i = _data.Channels.FindIndex(x => x.Id == c.Id);
            if (i >= 0) _data.Channels[i] = c; else _data.Channels.Add(c);
            _data.Guests.RemoveAll(g => g.Id == c.Id);   // conectado de verdade: deixa de ser só convidado
            Save();
        }
    }

    public void Remove(string id) { lock (_lock) { _data.Channels.RemoveAll(c => c.Id == id); Save(); } }

    public IReadOnlyList<GuestChannel> Guests { get { lock (_lock) return _data.Guests.ToList(); } }
    public GuestChannel? FindGuest(string id) { lock (_lock) return _data.Guests.FirstOrDefault(c => c.Id == id); }
    public void PutGuest(GuestChannel c)
    {
        lock (_lock)
        {
            if (_data.Guests.Find(x => x.Id == c.Id) is { } old) { old.Title = c.Title; old.Thumb = c.Thumb; old.Uploads = c.Uploads; }
            else _data.Guests.Add(c);
            Save();
        }
    }
    public void RemoveGuest(string id) { lock (_lock) { _data.Guests.RemoveAll(c => c.Id == id); Save(); } }

    /// <summary>Guarda (ou renomeia) um vídeo no canal acompanhado; título null o tira da lista.</summary>
    public void SaveVideo(string channel, string video, string? title)
    {
        lock (_lock)
        {
            if (_data.Guests.Find(c => c.Id == channel) is not { } g) return;
            g.Saved.RemoveAll(v => v.Id == video);
            if (title != null) g.Saved.Insert(0, new SavedVideo { Id = video, Title = title });
            Save();
        }
    }

    public IReadOnlyList<ApprovalRequest> Requests { get { lock (_lock) return _data.Requests.ToList(); } }
    public void AddRequest(ApprovalRequest r) { lock (_lock) { _data.Requests.Add(r); Save(); } }
    public void RemoveRequest(string id) { lock (_lock) { _data.Requests.RemoveAll(r => r.Id == id); Save(); } }

    // ---- cota: o Google zera à meia-noite do Pacífico; a conta é só do que ESTE computador gastou ----
    private static string Today()
    {
        var now = DateTime.UtcNow;
        try { now = TimeZoneInfo.ConvertTimeBySystemTimeZoneId(now, "Pacific Standard Time"); } catch (TimeZoneNotFoundException) { }
        return now.ToString("yyyy-MM-dd");
    }

    public int QuotaUsed { get { lock (_lock) return _data.QuotaDay == Today() ? _data.QuotaUsed : 0; } }

    public void Spend(int units)
    {
        lock (_lock)
        {
            string day = Today();
            _data.QuotaUsed = (_data.QuotaDay == day ? _data.QuotaUsed : 0) + units;
            _data.QuotaDay = day;
            try { Save(); } catch (IOException) { }
        }
    }
}
