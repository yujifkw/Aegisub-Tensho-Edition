using TenshoEdition.Companion;
using TenshoEdition.Companion.Update;
using Xunit;

namespace TenshoEdition.Companion.Tests;

public class VersionTests
{
    private static int Cmp(string a, string b) => Math.Sign(AppVersion.TryParse(a)!.CompareTo(AppVersion.TryParse(b)!));

    [Theory]
    [InlineData("0.1.10", "0.1.9", 1)]
    [InlineData("0.1.9", "0.1.10", -1)]
    [InlineData("1.0.0", "0.99.99", 1)]
    [InlineData("0.1.0", "0.1", 0)]
    [InlineData("v0.2.0", "0.2.0", 0)]
    [InlineData("0.1.1", "0.1.1-teste", 1)]
    [InlineData("0.1.1-teste", "0.1.0", 1)]
    [InlineData("0.1.1-beta.2", "0.1.1-beta.10", -1)]
    [InlineData("0.1.1-alpha", "0.1.1-beta", -1)]
    [InlineData("0.1.1-rc.1", "0.1.1-rc", 1)]
    [InlineData("0.1.1+abc", "0.1.1", 0)]
    public void Compara_versoes(string a, string b, int esperado) => Assert.Equal(esperado, Cmp(a, b));

    [Theory]
    [InlineData("")]
    [InlineData("abc")]
    [InlineData("1..2")]
    [InlineData("1.2.3.4.5")]
    [InlineData("1.2-")]
    public void Recusa_versao_invalida(string s) => Assert.Null(AppVersion.TryParse(s));
}

public class ManifestTests
{
    private const string Sha = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

    [Fact]
    public void Le_manifesto_completo()
    {
        string json = """
        {"version":"0.1.1","date":"2026-12-20","notes_pt":"pt","notes_en":"en","min_auto":"0.1.0",
         "packages":{"setup":{"url":"https://github.com/x/setup.exe","sha256":"@@SHA@@","size":10},
                     "scripts":{"version":"0.1.1","url":"https://github.com/x/s.zip","sha256":"@@SHAU@@","size":5}}}
        """.Replace("@@SHAU@@", Sha.ToUpperInvariant()).Replace("@@SHA@@", Sha);
        var m = UpdateManifest.Parse(json, out var err);
        Assert.Null(err);
        Assert.Equal("0.1.1", m!.Version.Text);
        Assert.Equal("pt", m.NotesPt);
        Assert.Equal("0.1.0", m.MinAuto!.Text);
        Assert.Equal(10, m.Setup!.Size);
        Assert.Equal(Sha, m.Scripts!.Sha256);   // normalizado em minúsculas
        Assert.Equal("0.1.1", m.Scripts.Version!.Text);
    }

    [Fact]
    public void Campos_opcionais_ausentes_ok()
    {
        var m = UpdateManifest.Parse("""{"version":"0.2.0"}""", out var err);
        Assert.Null(err);
        Assert.Null(m!.Setup); Assert.Null(m.Scripts); Assert.Null(m.NotesPt); Assert.Null(m.MinAuto);
    }

    [Theory]
    [InlineData("")]
    [InlineData("não é json")]
    [InlineData("[1,2]")]
    [InlineData("""{"date":"x"}""")]
    [InlineData("""{"version":"lixo"}""")]
    [InlineData("""{"version":"1.0.0","packages":{"setup":{"url":"https://github.com/a"}}}""")]
    [InlineData("""{"version":"1.0.0","packages":{"setup":{"url":"https://github.com/a","sha256":"curto"}}}""")]
    [InlineData("""{"version":"1.0.0","packages":{"scripts":{"sha256":"0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"}}}""")]
    public void Manifesto_invalido_da_erro(string json)
    {
        Assert.Null(UpdateManifest.Parse(json, out var err));
        Assert.False(string.IsNullOrEmpty(err));
    }
}

public class DecisionTests
{
    private const string Sha = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    private static AppVersion V(string s) => AppVersion.TryParse(s)!;
    private static PackageInfo P(string? v = null) => new("https://github.com/x/y", Sha, 1, v == null ? null : V(v));

    private static UpdateManifest M(string version, PackageInfo? setup = null, PackageInfo? scripts = null, string? minAuto = null) =>
        new() { Version = V(version), Setup = setup, Scripts = scripts, MinAuto = minAuto == null ? null : V(minAuto) };

    [Fact]
    public void Nada_quando_igual()
    {
        var d = UpdateDecision.Decide(V("0.1.0"), V("0.1.0"), M("0.1.0", P(), P()));
        Assert.Equal(UpdateKind.None, d.Kind);
    }

    [Fact]
    public void Completa_quando_setup_mais_novo()
    {
        var d = UpdateDecision.Decide(V("0.1.0"), V("0.1.0"), M("0.2.0", P(), P("0.2.0")));
        Assert.Equal(UpdateKind.Full, d.Kind);
        Assert.Equal("0.2.0", d.NewVersion!.Text);
    }

    [Fact]
    public void So_scripts_quando_setup_e_o_mesmo_instalado()
    {
        var d = UpdateDecision.Decide(V("0.1.0"), V("0.1.0"), M("0.1.1", P("0.1.0"), P("0.1.1")));
        Assert.Equal(UpdateKind.ScriptsOnly, d.Kind);
        Assert.Equal("0.1.1", d.NewVersion!.Text);
    }

    [Fact]
    public void Scripts_ja_aplicados_nao_repete()
    {
        var d = UpdateDecision.Decide(V("0.1.0"), V("0.1.1"), M("0.1.1", P("0.1.0"), P("0.1.1")));
        Assert.Equal(UpdateKind.None, d.Kind);
    }

    [Fact]
    public void Sem_pacote_nada()
    {
        Assert.Equal(UpdateKind.None, UpdateDecision.Decide(V("0.1.0"), V("0.1.0"), M("0.3.0")).Kind);
    }

    [Fact]
    public void Prerelease_e_ordenado()
    {
        var d = UpdateDecision.Decide(V("0.1.0"), V("0.1.0"), M("0.1.1-teste", P("0.1.0"), P("0.1.1-teste")));
        Assert.Equal(UpdateKind.ScriptsOnly, d.Kind);
    }

    [Fact]
    public void Min_auto_bloqueia_versao_antiga()
    {
        var d = UpdateDecision.Decide(V("0.1.0"), V("0.1.0"), M("0.5.0", P(), P("0.5.0"), minAuto: "0.3.0"));
        Assert.Equal(UpdateKind.Manual, d.Kind);
    }
}

[Collection("tensho-env")]
public class SecurityTests : IDisposable
{
    private readonly string _dir = Path.Combine(Path.GetTempPath(), "tensho-test-" + Guid.NewGuid().ToString("N"));
    public SecurityTests() => Directory.CreateDirectory(_dir);
    public void Dispose() { try { Directory.Delete(_dir, true); } catch { } }

    [Theory]
    [InlineData("https://github.com/yujifkw/x/releases/download/v1/a.exe", true)]
    [InlineData("https://objects.githubusercontent.com/abc", true)]
    [InlineData("https://release-assets.githubusercontent.com/abc", true)]
    [InlineData("http://github.com/a", false)]                     // só HTTPS
    [InlineData("https://evil.example.com/a.exe", false)]
    [InlineData("https://github.com.evil.com/a", false)]
    [InlineData("https://notgithub.com/a", false)]
    [InlineData("file:///C:/x/a.zip", false)]                      // local só quando o manifesto é local
    [InlineData("http://127.0.0.1:8080/a.zip", false)]
    public void Dominios_sem_local(string url, bool ok) => Assert.Equal(ok, UpdatePolicy.IsAllowed(new Uri(url), false));

    [Theory]
    [InlineData("file:///C:/x/a.zip", true)]
    [InlineData("http://127.0.0.1:8080/a.zip", true)]
    [InlineData("http://localhost:9/a.zip", true)]
    [InlineData("https://evil.example.com/a.exe", false)]
    [InlineData("http://evil.example.com/a.exe", false)]
    public void Dominios_com_local(string url, bool ok) => Assert.Equal(ok, UpdatePolicy.IsAllowed(new Uri(url), true));

    [Fact]
    public void Sha256_confere_e_detecta_adulteracao()
    {
        string f = Path.Combine(_dir, "a.bin");
        File.WriteAllText(f, "abc");
        const string abc = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
        Assert.Equal(abc, UpdatePolicy.Sha256Hex(f));
        Assert.True(UpdatePolicy.VerifySha256(f, abc));
        Assert.True(UpdatePolicy.VerifySha256(f, abc.ToUpperInvariant()));
        File.WriteAllText(f, "abd");
        Assert.False(UpdatePolicy.VerifySha256(f, abc));
        Assert.False(UpdatePolicy.VerifySha256(Path.Combine(_dir, "nao-existe"), abc));
    }

    [Fact]
    public void Processo_dentro_da_instalacao()
    {
        string app = @"C:\Users\x\Programs\Aegisub Tensho Edition";
        Assert.True(UpdatePolicy.IsInside(app + @"\aegisub.exe", app));
        Assert.True(UpdatePolicy.IsInside(app.ToUpperInvariant() + @"\sub\a.exe", app));
        Assert.False(UpdatePolicy.IsInside(@"C:\Program Files\Aegisub\aegisub.exe", app));
        Assert.False(UpdatePolicy.IsInside(app + @"-outro\aegisub.exe", app));
        Assert.False(UpdatePolicy.IsInside(null, app));
    }

    [Fact]
    public void Descobre_a_pasta_do_app_pelo_companion()
    {
        string app = Path.Combine(_dir, "app");
        string comp = Path.Combine(app, "tensho", "companion");
        Directory.CreateDirectory(comp);
        // sem marcador: fora de uma instalação
        Assert.Null(InstallInfo.Detect(comp));
        File.WriteAllText(Path.Combine(app, "tensho-edition.json"), """{"version":"0.1.0","scripts_version":"0.1.2","channel":"stable"}""");
        var info = InstallInfo.Detect(comp + Path.DirectorySeparatorChar);
        Assert.NotNull(info);
        Assert.Equal(app, info!.AppRoot);
        Assert.Equal("0.1.0", info.Version.Text);
        Assert.Equal("0.1.2", info.ScriptsVersion.Text);

        info.SaveScriptsVersion(AppVersion.TryParse("0.1.3")!);
        var again = InstallInfo.Load(app)!;
        Assert.Equal("0.1.3", again.ScriptsVersion.Text);
        Assert.Equal("0.1.0", again.Version.Text);
        Assert.Contains("stable", File.ReadAllText(Path.Combine(app, "tensho-edition.json")));   // preserva o resto
    }

    [Fact]
    public void Scripts_sem_scripts_version_usa_a_versao_do_app()
    {
        string app = Path.Combine(_dir, "app2");
        Directory.CreateDirectory(app);
        File.WriteAllText(Path.Combine(app, "tensho-edition.json"), """{"version":"0.2.0"}""");
        Assert.Equal("0.2.0", InstallInfo.Load(app)!.ScriptsVersion.Text);
        File.WriteAllText(Path.Combine(app, "tensho-edition.json"), "lixo");
        Assert.Null(InstallInfo.Load(app));
    }

    [Fact]
    public void Aplicar_scripts_faz_backup_e_atualiza_versao()
    {
        string app = Path.Combine(_dir, "app3");
        Directory.CreateDirectory(Path.Combine(app, "automation", "autoload"));
        File.WriteAllText(Path.Combine(app, "tensho-edition.json"), """{"version":"0.1.0"}""");
        File.WriteAllText(Path.Combine(app, "automation", "autoload", "a.lua"), "velho");
        string src = Path.Combine(_dir, "src");
        Directory.CreateDirectory(Path.Combine(src, "autoload"));
        File.WriteAllText(Path.Combine(src, "autoload", "a.lua"), "novo");
        File.WriteAllText(Path.Combine(src, "autoload", "b.lua"), "extra");
        File.WriteAllText(Path.Combine(src, "autoload", "igual.lua"), "mesmo");
        File.WriteAllText(Path.Combine(app, "automation", "autoload", "igual.lua"), "mesmo");
        string zip = Path.Combine(_dir, "s.zip");
        System.IO.Compression.ZipFile.CreateFromDirectory(src, zip);

        var info = InstallInfo.Load(app)!;
        string backup = UpdateService.ApplyScripts(info, zip, AppVersion.TryParse("0.1.1")!);
        Assert.Equal("novo", File.ReadAllText(Path.Combine(app, "automation", "autoload", "a.lua")));
        Assert.Equal("extra", File.ReadAllText(Path.Combine(app, "automation", "autoload", "b.lua")));
        Assert.Equal("velho", File.ReadAllText(Path.Combine(backup, "autoload", "a.lua")));
        Assert.EndsWith("0.1.0", backup);
        Assert.False(File.Exists(Path.Combine(backup, "autoload", "igual.lua")));   // arquivo igual não entra no backup
        Assert.Equal("0.1.1", InstallInfo.Load(app)!.ScriptsVersion.Text);
    }

    [Fact]
    public async Task Download_com_sha_errado_apaga_e_nao_instala()
    {
        string old = Environment.GetEnvironmentVariable("TENSHO_SETTINGS_DIR") ?? "";
        Environment.SetEnvironmentVariable("TENSHO_SETTINGS_DIR", Path.Combine(_dir, "cfg"));
        try
        {
            string f = Path.Combine(_dir, "pkg.zip");
            File.WriteAllText(f, "conteudo");
            var bad = new PackageInfo(new Uri(f).AbsoluteUri, new string('a', 64), 0, null);
            var ex = await Assert.ThrowsAsync<UpdateException>(() => UpdateService.DownloadAsync(bad, true, null, default));
            Assert.Contains("SHA-256", ex.Message);
            Assert.False(File.Exists(Path.Combine(AppPaths.Local, "updates", "pkg.zip")));

            var good = new PackageInfo(new Uri(f).AbsoluteUri, UpdatePolicy.Sha256Hex(f), new FileInfo(f).Length, null);
            string path = await UpdateService.DownloadAsync(good, true, null, default);
            Assert.True(File.Exists(path));

            var remote = new PackageInfo("https://evil.example.com/a.zip", new string('a', 64), 0, null);
            await Assert.ThrowsAsync<UpdateException>(() => UpdateService.DownloadAsync(remote, true, null, default));
        }
        finally { Environment.SetEnvironmentVariable("TENSHO_SETTINGS_DIR", old == "" ? null : old); }
    }

    private static List<System.Text.Json.Nodes.JsonObject> RunMode(InstallInfo? install, params string[] args)
    {
        using var ms = new MemoryStream();
        TenshoEdition.Companion.Service.UpdateMode.Run(args, ms, install);
        return System.Text.Encoding.UTF8.GetString(ms.ToArray()).Split('\n', StringSplitOptions.RemoveEmptyEntries)
            .Select(l => (System.Text.Json.Nodes.JsonObject)System.Text.Json.Nodes.JsonNode.Parse(l)!).ToList();
    }

    [Fact]
    public void Botao_checa_baixa_e_so_instala_o_arquivo_conferido()
    {
        string old = Environment.GetEnvironmentVariable("TENSHO_SETTINGS_DIR") ?? "";
        Environment.SetEnvironmentVariable("TENSHO_SETTINGS_DIR", Path.Combine(_dir, "cfg-botao"));
        try
        {
            string app = Path.Combine(_dir, "app-botao");
            Directory.CreateDirectory(app);
            File.WriteAllText(Path.Combine(app, "tensho-edition.json"), """{"version":"0.6.0"}""");
            var install = InstallInfo.Load(app)!;
            string setup = Path.Combine(_dir, "setup-novo.exe");
            File.WriteAllText(setup, "instalador");
            string manifest = Path.Combine(_dir, "latest.json");
            void Publish(string version, string sha) => File.WriteAllText(manifest,
                $$"""{"version":"{{version}}","notes_pt":"oi","notes_en":"hi","packages":{"setup":{"url":"{{new Uri(setup).AbsoluteUri}}","sha256":"{{sha}}","size":10} } }""");
            var settings = new AppSettings { UpdateManifestUrl = new Uri(manifest).AbsoluteUri };
            settings.Save();
            string good = UpdatePolicy.Sha256Hex(setup);

            Publish("0.7.0", good);
            var check = Assert.Single(RunMode(install, "--update-check", "--lang", "en"));
            Assert.Equal("full", (string?)check["kind"]);
            Assert.Equal("0.7.0", (string?)check["version"]);
            Assert.Equal("hi", (string?)check["notes"]);
            Assert.Null(AppSettings.Load().LastUpdateCheck);   // não mexe nas 24 h do aviso do preview

            var last = RunMode(install, "--update-download").Last();
            Assert.Equal(good, (string?)last["sha256"]);
            Assert.True(TenshoEdition.Companion.Service.UpdateMode.CanInstall((string?)last["setup"], good));
            Assert.False(TenshoEdition.Companion.Service.UpdateMode.CanInstall((string?)last["setup"], new string('a', 64)));
            Assert.False(TenshoEdition.Companion.Service.UpdateMode.CanInstall(setup, good));   // fora da pasta de downloads

            Publish("0.6.0", good);
            Assert.Equal("none", (string?)Assert.Single(RunMode(install, "--update-check"))["kind"]);
            Assert.NotNull(RunMode(install, "--update-download").Last()["error"]);

            Publish("0.8.0", new string('b', 64));
            Assert.Contains("SHA-256", (string?)RunMode(install, "--update-download").Last()["error"]);

            settings.AutoCheckUpdates = false;
            settings.Save();
            Assert.Equal("none", (string?)Assert.Single(RunMode(install, "--update-check"))["kind"]);
        }
        finally { Environment.SetEnvironmentVariable("TENSHO_SETTINGS_DIR", old == "" ? null : old); }
    }

    [Fact]
    public void Botao_manda_o_instalador_reabrir_o_aegisub()
    {
        Assert.EndsWith("/DIR=\"C:\\App\" /RELAUNCH=aegisub /REOPEN=\"D:\\a b.ass\"", TenshoEdition.Companion.Service.UpdateMode.SetupArguments(@"C:\App", @"D:\a b.ass"));
        Assert.EndsWith("/RELAUNCH=aegisub", TenshoEdition.Companion.Service.UpdateMode.SetupArguments(@"C:\App", null));
    }
}

public class AutoCheckTests
{
    [Fact]
    public void Checa_no_maximo_a_cada_24h_e_respeita_o_desligar()
    {
        var now = new DateTime(2026, 12, 20, 12, 0, 0, DateTimeKind.Utc);
        Assert.True(UpdateController.AutoCheckDue(new AppSettings(), now));
        Assert.False(UpdateController.AutoCheckDue(new AppSettings { LastUpdateCheck = now.AddHours(-3) }, now));
        Assert.True(UpdateController.AutoCheckDue(new AppSettings { LastUpdateCheck = now.AddHours(-25) }, now));
        Assert.False(UpdateController.AutoCheckDue(new AppSettings { AutoCheckUpdates = false }, now));
    }

    [Fact]
    public void Escolhe_notas_pelo_idioma_com_reserva()
    {
        var m = new UpdateManifest { Version = AppVersion.TryParse("1.0.0")!, NotesPt = "oi", NotesEn = null };
        Assert.Equal("oi", UpdateController.PickNotes(m, true));
        Assert.Equal("oi", UpdateController.PickNotes(m, false));
    }
}
