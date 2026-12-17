using System.Diagnostics;
using System.Text;
using YTSubConverter.Shared;
using YTSubConverter.Shared.Formats;
using YTSubConverter.Shared.Formats.Ass;

namespace TenshoEdition.Companion.Conversion;

/// <summary>Resultado de uma conversão ASS para YTT.</summary>
public sealed record ConversionResult(string? Ytt, double Ms, IReadOnlyList<string> Warnings, string? Error);

/// <summary>Conversão ASS para YTT em memória, igual à do YTSubConverter.exe (mesma biblioteca).</summary>
public static class YttConverter
{
    static YttConverter()
    {
        YTSubConverter.Shared.OperatingSystem.IsWindows = true;
    }

    /// <summary>Opções do usuário primeiro, padrões embutidos depois (mesma ordem do exe).</summary>
    public static List<AssStyleOptions> LoadStyleOptions(string? userFile)
    {
        var list = AssStyleOptionsList.LoadFromFile(userFile ?? "");
        list.AddRange(AssStyleOptionsList.LoadFromString(Resources.DefaultStyleOptions));
        return list;
    }

    /// <summary>Converte o texto ASS. Lança exceção se o conversor falhar.</summary>
    public static string Convert(string assText, List<AssStyleOptions> styleOptions)
    {
        var ass = new AssDocument(new StringReader(assText), styleOptions);
        var ytt = new YttDocument(ass);
        using var writer = new Utf8StringWriter();
        ytt.Save(writer);
        return writer.ToString();
    }

    /// <summary>Converte medindo o tempo; exceções viram <see cref="ConversionResult.Error"/>.</summary>
    public static ConversionResult TryConvert(string assText, string? styleOptionsFile)
    {
        var sw = Stopwatch.StartNew();
        try
        {
            var options = LoadStyleOptions(styleOptionsFile);
            string ytt = Convert(assText, options);
            var warnings = new List<string>();
            if (!string.IsNullOrEmpty(styleOptionsFile) && !File.Exists(styleOptionsFile))
                warnings.Add($"StyleOptions.xml não encontrado: {styleOptionsFile}");
            return new ConversionResult(ytt, sw.Elapsed.TotalMilliseconds, warnings, null);
        }
        catch (Exception e)
        {
            return new ConversionResult(null, sw.Elapsed.TotalMilliseconds, Array.Empty<string>(), $"Falha na conversão: {e.Message}");
        }
    }

    // StringWriter comum declara encoding="utf-16" no XML; o exe oficial grava utf-8.
    private sealed class Utf8StringWriter : StringWriter
    {
        public override Encoding Encoding => new UTF8Encoding(false);
    }
}
