using System.Drawing;
using System.Text;
using System.Text.Json.Nodes;
using TenshoEdition.Companion;
using TenshoEdition.Companion.Conversion;
using TenshoEdition.Companion.Service;
using Xunit;
using YTSubConverter.Shared;
using YTSubConverter.Shared.Formats;
using YTSubConverter.Shared.Formats.Ass;

namespace TenshoEdition.Companion.Tests;

/// <summary>Exportar YTT (2.14): mesma saída do YTSubConverter original com as mesmas opções.</summary>
[Collection("tensho-env")]   // a CLI original lê o StyleOptions.xml ao lado da DLL e AppPaths lê TENSHO_SETTINGS_DIR: sem paralelismo
public class ExportTests : IDisposable
{
    private readonly string _dir = Path.Combine(Path.GetTempPath(), "tensho-export-" + Guid.NewGuid().ToString("N"));
    private readonly string _beside = AssStyleOptionsList.GetDefaultFilePath();

    public ExportTests() { Directory.CreateDirectory(_dir); YTSubConverter.Shared.OperatingSystem.IsWindows = true; }
    public void Dispose()
    {
        try { Directory.Delete(_dir, true); } catch { }
        try { File.Delete(_beside); } catch { }
    }

    private static string RepoRoot()
    {
        for (var d = new DirectoryInfo(AppContext.BaseDirectory); d != null; d = d.Parent)
            if (File.Exists(Path.Combine(d.FullName, "PLAN.md"))) return d.FullName;
        throw new InvalidOperationException("raiz do repositório não encontrada");
    }

    private string Copy(string fixture)
    {
        string src = Path.Combine(RepoRoot(), fixture);
        string dst = Path.Combine(_dir, Path.GetFileName(src));
        File.Copy(src, dst);
        return dst;
    }

    /// <summary>O que o YTSubConverter.exe faz com `YTSubConverter.exe entrada.ass saida.ytt` (CommandLineHandler da biblioteca).</summary>
    private static void OriginalCli(string ass, string ytt) => CommandLineHandler.Handle([ass, ytt], null!);

    [Theory]
    [InlineData("third_party/YTSubConverter/sample1.ass")]
    [InlineData("third_party/YTSubConverter/sample2.ass")]
    [InlineData("reference-kit/calibracao.ass")]
    public void Sem_opcoes_personalizadas_o_ytt_e_identico_ao_do_YTSubConverter(string fixture)
    {
        string ass = Copy(fixture);
        File.Delete(_beside);
        string original = Path.Combine(_dir, "original.ytt");
        OriginalCli(ass, original);
        Assert.True(File.Exists(original));

        var session = YttExportSession.Open(ass, Path.Combine(_dir, "nao-existe.xml"));
        session.Export();
        Assert.Equal(Path.ChangeExtension(ass, ".ytt"), session.YttPath);
        Assert.Equal(File.ReadAllBytes(original), File.ReadAllBytes(session.YttPath));
    }

    [Fact]
    public void Com_opcoes_por_estilo_o_ytt_e_identico_ao_do_YTSubConverter_com_as_mesmas_opcoes()
    {
        string ass = Copy("third_party/YTSubConverter/sample1.ass");
        string optionsFile = Path.Combine(_dir, "StyleOptions.xml");

        // a janela: abre o estilo "Note" (tem sombra), liga chanfro + sombra dura, karaokê e destaque da palavra
        var session = YttExportSession.Open(ass, optionsFile);
        var note = session.Styles.Single(s => s.Name == "Note");
        Assert.False(note.Builtin);
        note.Options.SetShadowTypeEnabled(ShadowType.Bevel, true);
        note.Options.SetShadowTypeEnabled(ShadowType.HardShadow, true);
        StyleOptionRules.SetKaraoke(note.Options, true);
        StyleOptionRules.SetHighlight(note.Style, note.Options, true);
        note.Options.CurrentWordTextColor = Color.FromArgb(0xFF, 0xAA, 0x00);
        session.SaveOptions();
        session.Export();

        // o YTSubConverter original lê o mesmo StyleOptions.xml (ao lado do exe) e converte
        File.Copy(optionsFile, _beside, true);
        string original = Path.Combine(_dir, "original.ytt");
        OriginalCli(ass, original);

        byte[] ours = File.ReadAllBytes(session.YttPath);
        Assert.Equal(File.ReadAllBytes(original), ours);
        // e as opções realmente mudaram a saída (não é o mesmo arquivo do teste sem opções)
        File.Delete(_beside);
        string plain = Path.Combine(_dir, "plain.ytt");
        OriginalCli(ass, plain);
        Assert.NotEqual(File.ReadAllBytes(plain), ours);
    }

    [Fact]
    public void Opcoes_salvas_so_com_os_estilos_personalizados_e_voltam_na_proxima_abertura()
    {
        string ass = Copy("third_party/YTSubConverter/sample1.ass");
        string optionsFile = Path.Combine(_dir, "sub", "StyleOptions.xml");   // a pasta ainda não existe
        var s1 = YttExportSession.Open(ass, optionsFile);
        var note = s1.Styles.Single(s => s.Name == "Note");
        note.Options.SetShadowTypeEnabled(ShadowType.Bevel, true);
        StyleOptionRules.SetKaraoke(note.Options, true);
        s1.SaveOptions();
        Assert.True(File.Exists(optionsFile));

        var saved = AssStyleOptionsList.LoadFromFile(optionsFile);
        var builtinNames = AssStyleOptionsList.LoadFromString(Resources.DefaultStyleOptions).Select(o => o.Name).ToHashSet();
        Assert.DoesNotContain(saved, o => builtinNames.Contains(o.Name));

        var s2 = YttExportSession.Open(ass, optionsFile);
        var again = s2.Styles.Single(s => s.Name == "Note").Options;
        Assert.True(again.IsKaraoke);
        Assert.Contains(ShadowType.Bevel, again.ShadowTypes);
    }

    [Fact]
    public void Regras_dos_controles_seguem_a_janela_do_YTSubConverter()
    {
        string ass = Copy("third_party/YTSubConverter/sample1.ass");
        var session = YttExportSession.Open(ass, Path.Combine(_dir, "o.xml"));
        // contorno sem caixa (BorderStyle 1) vira brilho travado, como no exe
        var glow = YttExportSession.Open(Copy("reference-kit/calibracao.ass"), Path.Combine(_dir, "g.xml")).Styles.Single(s => s.Name == "Glow");
        Assert.True(StyleOptionRules.GlowLocked(glow.Style));
        Assert.True(StyleOptionRules.IsShadowTypeOn(glow.Style, glow.Options, ShadowType.Glow));
        var note = session.Styles.Single(s => s.Name == "Note");     // contorno em caixa + sombra 2: sombra editável, brilho livre
        Assert.False(StyleOptionRules.GlowLocked(note.Style));
        Assert.True(StyleOptionRules.ShadowTypesEnabled(note.Style));
        Assert.False(StyleOptionRules.HighlightOn(note.Options));

        StyleOptionRules.SetKaraoke(note.Options, true);
        StyleOptionRules.SetHighlight(note.Style, note.Options, true);
        Assert.True(StyleOptionRules.HighlightOn(note.Options));
        Assert.Equal(note.Style.PrimaryColor, note.Options.CurrentWordTextColor);
        Assert.True(StyleOptionRules.ShadowColorEnabled(note.Style, note.Options));
        StyleOptionRules.SetKaraoke(note.Options, false);   // desligar o karaokê zera o destaque
        Assert.False(StyleOptionRules.HighlightOn(note.Options));
        Assert.True(StyleOptionRules.ParseColor("#FFAA00") == Color.FromArgb(0xFF, 0xAA, 0x00));
        Assert.True(StyleOptionRules.ParseColor("zzz").IsEmpty);
    }

    [Fact]
    public void Karaoke_em_todos_liga_e_desliga_so_os_estilos_editaveis_e_grava_no_xml()
    {
        string ass = Copy("third_party/YTSubConverter/sample1.ass");
        string xml = Path.Combine(_dir, "k.xml");
        var session = YttExportSession.Open(ass, xml);
        var editable = session.Styles.Where(x => !x.Builtin).ToList();
        Assert.True(editable.Count >= 2);
        Assert.All(editable, x => Assert.False(x.Options.IsKaraoke));

        int n = session.SetKaraokeAll(true);
        Assert.Equal(editable.Count, n);
        Assert.All(editable, x => Assert.True(x.Options.IsKaraoke));
        Assert.All(session.Styles.Where(x => x.Builtin), x => Assert.Equal(x.Options.IsKaraoke, YttExportSession.Open(ass, Path.Combine(_dir, "novo.xml")).Styles.Single(y => y.Name == x.Name).Options.IsKaraoke));
        Assert.Equal(0, session.SetKaraokeAll(true));   // já ligado: nada a mudar

        session.SaveOptions();
        var saved = AssStyleOptionsList.LoadFromFile(xml);
        Assert.All(editable, x => Assert.True(saved.Single(o => o.Name == x.Name).IsKaraoke));
        var again = YttExportSession.Open(ass, xml);
        Assert.All(again.Styles.Where(x => !x.Builtin), x => Assert.True(x.Options.IsKaraoke));

        Assert.Equal(editable.Count, session.SetKaraokeAll(false));
        Assert.All(editable, x => Assert.False(x.Options.IsKaraoke));
    }

    [Fact]
    public void Aplicar_a_todos_copia_sombra_karaoke_e_cores_respeitando_cada_estilo()
    {
        string ass = Copy("third_party/YTSubConverter/sample1.ass");
        string xml = Path.Combine(_dir, "a.xml");
        var session = YttExportSession.Open(ass, xml);
        var editable = session.Styles.Where(x => !x.Builtin).ToList();
        var src = editable.First(x => x.Style.HasShadow);
        src.Options.SetShadowTypeEnabled(ShadowType.HardShadow, true);
        src.Options.SetShadowTypeEnabled(ShadowType.Bevel, true);
        StyleOptionRules.SetKaraoke(src.Options, true);
        StyleOptionRules.SetHighlight(src.Style, src.Options, true);
        src.Options.CurrentWordTextColor = Color.FromArgb(0x12, 0x34, 0x56);
        src.Options.CurrentWordShadowColor = Color.FromArgb(0xAB, 0xCD, 0xEF);

        var others = editable.Where(x => x != src).ToList();
        Assert.NotEmpty(others);
        int n = session.ApplyToAll(src);
        Assert.True(n > 0);
        foreach (var t in others)
        {
            Assert.True(t.Options.IsKaraoke);
            Assert.Equal(Color.FromArgb(0x12, 0x34, 0x56).ToArgb(), t.Options.CurrentWordTextColor.ToArgb());
            if (t.Style.HasShadow)
            {
                Assert.Contains(ShadowType.HardShadow, t.Options.ShadowTypes);
                Assert.Contains(ShadowType.Bevel, t.Options.ShadowTypes);
                Assert.Equal(Color.FromArgb(0xAB, 0xCD, 0xEF).ToArgb(), t.Options.CurrentWordShadowColor.ToArgb());
            }
            else
            {
                Assert.True(t.Options.CurrentWordShadowColor.IsEmpty);   // sem sombra: a cor da sombra não se aplica
                Assert.DoesNotContain(ShadowType.HardShadow, t.Options.ShadowTypes);
            }
            if (!(t.Style.HasOutline && !t.Style.HasOutlineBox)) Assert.True(t.Options.CurrentWordOutlineColor.IsEmpty);
        }
        Assert.Equal(0, session.ApplyToAll(src));   // idempotente

        // desligando o karaokê na origem e aplicando de novo, o destaque some em todos
        StyleOptionRules.SetKaraoke(src.Options, false);
        session.ApplyToAll(src);
        Assert.All(others, t => { Assert.False(t.Options.IsKaraoke); Assert.False(StyleOptionRules.HighlightOn(t.Options)); });

        // grava no StyleOptions.xml e a conversão usa as opções (muda a saída)
        session.SaveOptions();
        var reopened = YttExportSession.Open(ass, xml);
        Assert.All(reopened.Styles.Where(x => !x.Builtin && x.Style.HasShadow), t => Assert.Contains(ShadowType.HardShadow, t.Options.ShadowTypes));
    }

    [Fact]
    public void ExportMode_no_ui_grava_ao_lado_do_ass_e_pergunta_antes_de_sobrescrever()
    {
        string ass = Copy("reference-kit/calibracao.ass");
        string ytt = Path.ChangeExtension(ass, ".ytt");
        string opts = Path.Combine(_dir, "o.xml");

        (int code, JsonObject json) Run(params string[] extra)
        {
            using var ms = new MemoryStream();
            int c = ExportMode.Run(["--export-ytt", ass, "--no-ui", "--options", opts, .. extra], ms);
            return (c, (JsonObject)JsonNode.Parse(Encoding.UTF8.GetString(ms.ToArray()))!);
        }

        var (c1, j1) = Run();
        Assert.Equal(0, c1);
        Assert.True(j1["ok"]!.GetValue<bool>());
        Assert.Equal(ytt, j1["path"]!.GetValue<string>());
        Assert.True(File.Exists(ytt));

        File.WriteAllText(ytt, "antigo");
        var (c2, j2) = Run();                       // existe e não pediram para sobrescrever
        Assert.Equal(1, c2);
        Assert.Equal("antigo", File.ReadAllText(ytt));
        Assert.Contains("já existe", j2["error"]!.GetValue<string>());

        var (c3, _) = Run("--overwrite");
        Assert.Equal(0, c3);
        Assert.NotEqual("antigo", File.ReadAllText(ytt, Encoding.UTF8));

        using var ms = new MemoryStream();
        Assert.Equal(1, ExportMode.Run(["--export-ytt", Path.Combine(_dir, "nao-existe.ass"), "--no-ui"], ms));
    }

    [Fact]
    public void Padrao_do_preview_usa_o_StyleOptions_criado_pela_exportacao()
    {
        string root = Path.Combine(_dir, "settings");
        var s = new AppSettings();
        var prev = Environment.GetEnvironmentVariable("TENSHO_SETTINGS_DIR");
        Environment.SetEnvironmentVariable("TENSHO_SETTINGS_DIR", root);
        try
        {
            Assert.Null(s.ResolveStyleOptions());
            Assert.Null(s.ResolveEffectiveStyleOptions());          // ainda não existe
            Assert.Equal(Path.Combine(root, "StyleOptions.xml"), YttExportSession.DefaultOptionsFile(s));
            Directory.CreateDirectory(root);
            File.WriteAllText(Path.Combine(root, "StyleOptions.xml"), "<StyleOptions/>");
            Assert.Equal(Path.Combine(root, "StyleOptions.xml"), s.ResolveEffectiveStyleOptions());
            s.StyleOptions = @"D:\x.xml";                           // o configurado sempre tem prioridade
            Assert.Equal(@"D:\x.xml", s.ResolveEffectiveStyleOptions());
        }
        finally { Environment.SetEnvironmentVariable("TENSHO_SETTINGS_DIR", prev); }
    }
}
