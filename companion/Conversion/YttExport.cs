using System.Drawing;
using YTSubConverter.Shared;
using YTSubConverter.Shared.Formats;
using YTSubConverter.Shared.Formats.Ass;
using YTSubConverter.Shared.Util;

namespace TenshoEdition.Companion.Conversion;

/// <summary>Um estilo do .ass com as opções de conversão do YTSubConverter (as mesmas que a janela dele mostra).</summary>
public sealed class ExportStyle
{
    public required AssStyle Style { get; init; }
    public required AssStyleOptions Options { get; init; }
    /// <summary>Opção padrão embutida do YTSubConverter: ele a mostra, mas não deixa editar.</summary>
    public bool Builtin { get; init; }
    public string Name => Style.Name;
    public override string ToString() => Name;
}

/// <summary>
/// Exportar YTT (etapa 2.14): a mesma conversão do YTSubConverter.exe (biblioteca <c>YTSubConverter.Shared</c>, o mesmo
/// caminho do botão "Convert": <c>new AssDocument(arquivo, opções)</c> + <c>new YttDocument(...).Save(arquivo)</c>),
/// com as opções por estilo que a janela dele oferece. O .ytt sai ao lado do .ass, com o mesmo nome.
/// </summary>
public sealed class YttExportSession
{
    public string AssPath { get; }
    public string YttPath { get; }
    /// <summary>Onde as opções personalizadas são lidas e gravadas (o mesmo StyleOptions.xml que o preview usa).</summary>
    public string StyleOptionsFile { get; }
    public IReadOnlyList<ExportStyle> Styles { get; }
    private readonly List<AssStyleOptions> _custom;
    private readonly HashSet<string> _builtinNames;

    private YttExportSession(string assPath, string optionsFile, List<ExportStyle> styles, List<AssStyleOptions> custom, HashSet<string> builtinNames)
    {
        AssPath = assPath;
        YttPath = Path.ChangeExtension(assPath, ".ytt");
        StyleOptionsFile = optionsFile;
        Styles = styles;
        _custom = custom;
        _builtinNames = builtinNames;
    }

    static YttExportSession()
    {
        YTSubConverter.Shared.OperatingSystem.IsWindows = true;
    }

    /// <summary>Arquivo de opções: o configurado (settings.json / ao lado do YTSubConverter.exe) ou o padrão do Edition.</summary>
    public static string DefaultOptionsFile(AppSettings settings)
        => settings.ResolveStyleOptions() ?? AppSettings.DefaultStyleOptionsFile;

    /// <summary>Lê o .ass (já salvo em disco) e monta a lista de estilos com as opções atuais, como a janela do YTSubConverter.</summary>
    public static YttExportSession Open(string assPath, string optionsFile)
    {
        var builtin = AssStyleOptionsList.LoadFromString(Resources.DefaultStyleOptions);
        var custom = AssStyleOptionsList.LoadFromFile(optionsFile);
        // mesma regra do exe: opções do arquivo primeiro, padrões embutidos depois (o último nome repetido vence)
        var byName = custom.Concat(builtin).ToDictionaryOverwrite(o => o.Name);
        var builtinNames = builtin.Select(o => o.Name).ToHashSet();

        var doc = new AssDocument(assPath, byName.Values.ToList());
        var styles = new List<ExportStyle>();
        foreach (AssStyle s in doc.Styles)
        {
            if (!byName.TryGetValue(s.Name, out var opt))
            {
                opt = new AssStyleOptions(s);   // estilo novo: padrão do YTSubConverter (brilho se tem contorno, sombra suave se tem sombra)
                byName[s.Name] = opt;
                custom.Add(opt);
            }
            styles.Add(new ExportStyle { Style = s, Options = opt, Builtin = builtinNames.Contains(s.Name) });
        }
        return new YttExportSession(assPath, optionsFile, styles, custom, builtinNames);
    }

    /// <summary>Converte com as opções atuais e grava o .ytt (<see cref="YttPath"/>), igual ao botão Convert do YTSubConverter.</summary>
    public void Export(string? yttPath = null)
    {
        var builtin = AssStyleOptionsList.LoadFromString(Resources.DefaultStyleOptions);
        var options = _custom.Concat(builtin).ToList();
        var input = new AssDocument(AssPath, options);
        new YttDocument(input).Save(yttPath ?? YttPath);
    }

    /// <summary>
    /// "Aplicar a todos os estilos" (2.15): copia as opções do estilo <paramref name="source"/> (tipos de sombra, karaokê e as
    /// três cores do destaque) para todos os outros estilos editáveis. Cada destino segue as regras da janela: tipos de sombra só
    /// se o estilo tem sombra, cor do contorno só com contorno sem caixa, cor da sombra só com sombra. A imagem de fundo não entra.
    /// Devolve quantos estilos foram alterados.
    /// </summary>
    public int ApplyToAll(ExportStyle source) => StyleOptionRules.ApplyToAll(source, Styles);

    /// <summary>"Karaokê em todos os estilos" (2.15): liga (ou desliga) "Use for karaoke" em todos os estilos editáveis.</summary>
    public int SetKaraokeAll(bool on) => StyleOptionRules.SetKaraokeAll(Styles, on);

    /// <summary>Grava as opções personalizadas (as embutidas ficam de fora), como o exe faz ao fechar.</summary>
    public void SaveOptions()
    {
        string? dir = Path.GetDirectoryName(StyleOptionsFile);
        if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);
        AssStyleOptionsList.SaveToFile(_custom.Where(o => !_builtinNames.Contains(o.Name)), StyleOptionsFile);
    }
}

/// <summary>Regras dos controles da janela (as mesmas do MainForm do YTSubConverter), sem depender de WinForms.</summary>
public static class StyleOptionRules
{
    /// <summary>Contorno sem caixa vira brilho fixo (o exe marca "Glow" e trava a caixa).</summary>
    public static bool GlowLocked(AssStyle style) => style.HasOutline && !style.HasOutlineBox;

    public static bool ShadowTypesEnabled(AssStyle style) => style.HasShadow;

    public static bool IsShadowTypeOn(AssStyle style, AssStyleOptions o, ShadowType t)
        => t == ShadowType.Glow && GlowLocked(style) || style.HasShadow && o.ShadowTypes.Contains(t);

    public static bool HighlightOn(AssStyleOptions o) => o.IsKaraoke && !o.CurrentWordTextColor.IsEmpty;

    public static bool OutlineColorEnabled(AssStyle style, AssStyleOptions o) => HighlightOn(o) && style.HasOutline && !style.HasOutlineBox;
    public static bool ShadowColorEnabled(AssStyle style, AssStyleOptions o) => HighlightOn(o) && style.HasShadow;

    /// <summary>"Use for karaoke": ligar/desligar zera o destaque da palavra atual (como no exe).</summary>
    public static void SetKaraoke(AssStyleOptions o, bool on)
    {
        o.IsKaraoke = on;
        ClearHighlight(o);
    }

    /// <summary>"Highlight current word": ligado, as cores partem das do estilo; desligado, ficam vazias.</summary>
    public static void SetHighlight(AssStyle style, AssStyleOptions o, bool on)
    {
        if (!on) { ClearHighlight(o); return; }
        o.CurrentWordTextColor = style.PrimaryColor;
        o.CurrentWordOutlineColor = style.HasOutline && !style.HasOutlineBox ? style.OutlineColor : Color.Empty;
        o.CurrentWordShadowColor = style.HasShadow ? style.ShadowColor : Color.Empty;
    }

    private static void ClearHighlight(AssStyleOptions o)
    {
        o.CurrentWordTextColor = Color.Empty;
        o.CurrentWordOutlineColor = Color.Empty;
        o.CurrentWordShadowColor = Color.Empty;
    }

    /// <summary>Ver <see cref="YttExportSession.ApplyToAll"/>.</summary>
    public static int ApplyToAll(ExportStyle source, IEnumerable<ExportStyle> all)
    {
        var src = source.Options;
        bool highlight = HighlightOn(src);
        int changed = 0;
        foreach (var t in all)
        {
            if (t.Builtin || ReferenceEquals(t, source)) continue;
            var before = Snapshot(t.Options);
            var o = t.Options;
            if (t.Style.HasShadow)
            {
                foreach (var type in new[] { ShadowType.Glow, ShadowType.Bevel, ShadowType.SoftShadow, ShadowType.HardShadow })
                    o.SetShadowTypeEnabled(type, src.ShadowTypes.Contains(type));
            }
            o.IsKaraoke = src.IsKaraoke;
            ClearHighlight(o);
            if (src.IsKaraoke && highlight)
            {
                o.CurrentWordTextColor = src.CurrentWordTextColor;
                o.CurrentWordOutlineColor = OutlineColorEnabled(t.Style, o) ? src.CurrentWordOutlineColor : Color.Empty;
                o.CurrentWordShadowColor = ShadowColorEnabled(t.Style, o) ? src.CurrentWordShadowColor : Color.Empty;
            }
            if (Snapshot(o) != before) changed++;
        }
        return changed;
    }

    /// <summary>Ver <see cref="YttExportSession.SetKaraokeAll"/>. Estilos que já estão no estado pedido não mudam (o destaque é mantido).</summary>
    public static int SetKaraokeAll(IEnumerable<ExportStyle> all, bool on)
    {
        int changed = 0;
        foreach (var t in all)
        {
            if (t.Builtin || t.Options.IsKaraoke == on) continue;
            SetKaraoke(t.Options, on);
            changed++;
        }
        return changed;
    }

    private static string Snapshot(AssStyleOptions o)
        => string.Join("|", o.ShadowTypes.OrderBy(x => x)) + ";" + o.IsKaraoke + ";" + o.CurrentWordTextColor.ToArgb()
           + ";" + o.CurrentWordOutlineColor.ToArgb() + ";" + o.CurrentWordShadowColor.ToArgb();

    /// <summary>Cor "#RRGGBB" digitada; vazio ou inválido vira <see cref="Color.Empty"/> (sem mudar nada além disso).</summary>
    public static Color ParseColor(string text)
    {
        try { return ColorUtil.FromHtml(text.Trim()); }
        catch (FormatException) { return Color.Empty; }
    }
}
