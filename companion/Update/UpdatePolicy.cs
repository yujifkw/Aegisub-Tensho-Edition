using System.Security.Cryptography;

namespace TenshoEdition.Companion.Update;

/// <summary>Regras de segurança: de onde se pode baixar e como conferir o arquivo.</summary>
public static class UpdatePolicy
{
    private static readonly string[] AllowedHosts =
    [
        "github.com",
        "objects.githubusercontent.com",
        // destino atual dos redirecionamentos dos assets de release do GitHub
        "release-assets.githubusercontent.com",
    ];

    public static bool IsLocal(Uri u) =>
        u.IsFile || ((u.Scheme == Uri.UriSchemeHttp || u.Scheme == Uri.UriSchemeHttps) &&
                     (u.IsLoopback || string.Equals(u.Host, "localhost", StringComparison.OrdinalIgnoreCase)));

    /// <summary>HTTPS nos domínios do GitHub; com <paramref name="allowLocal"/> também file:// e localhost (teste).</summary>
    public static bool IsAllowed(Uri u, bool allowLocal)
    {
        if (!u.IsAbsoluteUri) return false;
        if (allowLocal && IsLocal(u)) return true;
        if (u.Scheme != Uri.UriSchemeHttps) return false;
        return AllowedHosts.Any(h => string.Equals(u.Host, h, StringComparison.OrdinalIgnoreCase));
    }

    public static string Sha256Hex(string file)
    {
        using var fs = File.OpenRead(file);
        return Convert.ToHexString(SHA256.HashData(fs)).ToLowerInvariant();
    }

    public static bool VerifySha256(string file, string expectedHex) =>
        File.Exists(file) && string.Equals(Sha256Hex(file), expectedHex.Trim(), StringComparison.OrdinalIgnoreCase);

    /// <summary>O caminho de um processo está dentro da pasta de instalação (nunca o Aegisub de outro lugar).</summary>
    public static bool IsInside(string? path, string appRoot)
    {
        if (string.IsNullOrEmpty(path)) return false;
        string root = Path.GetFullPath(appRoot).TrimEnd('\\', '/') + Path.DirectorySeparatorChar;
        return Path.GetFullPath(path).StartsWith(root, StringComparison.OrdinalIgnoreCase);
    }
}
