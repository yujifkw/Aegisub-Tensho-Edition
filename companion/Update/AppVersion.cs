namespace TenshoEdition.Companion.Update;

/// <summary>Versão no estilo SemVer: 1 a 4 números, pré-release opcional (0.1.1-teste). Metadados (+x) são ignorados.</summary>
public sealed class AppVersion : IComparable<AppVersion>, IEquatable<AppVersion>
{
    private readonly int[] _nums;
    private readonly string[] _pre;

    public string Text { get; }

    private AppVersion(string text, int[] nums, string[] pre) { Text = text; _nums = nums; _pre = pre; }

    public bool IsPreRelease => _pre.Length > 0;

    public static bool TryParse(string? s, out AppVersion version)
    {
        version = null!;
        if (string.IsNullOrWhiteSpace(s)) return false;
        string t = s.Trim();
        if (t.Length > 0 && (t[0] == 'v' || t[0] == 'V')) t = t[1..];
        int plus = t.IndexOf('+');
        if (plus >= 0) t = t[..plus];
        string core = t, pre = "";
        int dash = t.IndexOf('-');
        if (dash >= 0) { core = t[..dash]; pre = t[(dash + 1)..]; if (pre.Length == 0) return false; }
        var parts = core.Split('.');
        if (parts.Length is < 1 or > 4) return false;
        var nums = new int[parts.Length];
        for (int i = 0; i < parts.Length; i++)
        {
            if (parts[i].Length == 0 || !parts[i].All(char.IsAsciiDigit) || !int.TryParse(parts[i], out nums[i])) return false;
        }
        string[] ids = pre.Length == 0 ? [] : pre.Split('.');
        if (ids.Any(x => x.Length == 0)) return false;
        version = new AppVersion(t, nums, ids);
        return true;
    }

    public static AppVersion? TryParse(string? s) => TryParse(s, out var v) ? v : null;

    public int CompareTo(AppVersion? other)
    {
        if (other is null) return 1;
        int n = Math.Max(_nums.Length, other._nums.Length);
        for (int i = 0; i < n; i++)
        {
            int a = i < _nums.Length ? _nums[i] : 0, b = i < other._nums.Length ? other._nums[i] : 0;
            if (a != b) return a.CompareTo(b);
        }
        // sem pré-release vale mais que com pré-release (0.1.1 > 0.1.1-teste)
        if (_pre.Length == 0 && other._pre.Length == 0) return 0;
        if (_pre.Length == 0) return 1;
        if (other._pre.Length == 0) return -1;
        int m = Math.Min(_pre.Length, other._pre.Length);
        for (int i = 0; i < m; i++)
        {
            string x = _pre[i], y = other._pre[i];
            bool xn = x.All(char.IsAsciiDigit), yn = y.All(char.IsAsciiDigit);
            int c;
            if (xn && yn) c = CompareDigits(x, y);
            else if (xn) c = -1;          // identificador numérico < alfanumérico
            else if (yn) c = 1;
            else c = string.CompareOrdinal(x, y);
            if (c != 0) return c;
        }
        return _pre.Length.CompareTo(other._pre.Length);
    }

    private static int CompareDigits(string x, string y)
    {
        x = x.TrimStart('0'); y = y.TrimStart('0');
        if (x.Length != y.Length) return x.Length.CompareTo(y.Length);
        return string.CompareOrdinal(x, y);
    }

    public bool Equals(AppVersion? other) => other is not null && CompareTo(other) == 0;
    public override bool Equals(object? obj) => obj is AppVersion v && Equals(v);
    public override int GetHashCode() => 0;
    public override string ToString() => Text;

    public static bool operator >(AppVersion a, AppVersion b) => a.CompareTo(b) > 0;
    public static bool operator <(AppVersion a, AppVersion b) => a.CompareTo(b) < 0;
    public static bool operator >=(AppVersion a, AppVersion b) => a.CompareTo(b) >= 0;
    public static bool operator <=(AppVersion a, AppVersion b) => a.CompareTo(b) <= 0;
}
