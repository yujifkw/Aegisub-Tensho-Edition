using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using TenshoEdition.Companion.Conversion;

namespace TenshoEdition.Companion.Service;

/// <summary>
/// <c>TenshoPreview.exe --export-ytt &lt;arquivo.ass&gt; [--lang pt|en] [--no-ui [--overwrite]] [--style nome] [--screenshot arquivo.png]</c>:
/// o comando "Exportar YTT (YTSubConverter)" do Aegisub. Mostra as opções do YTSubConverter e grava o .ytt ao lado do .ass.
/// Resposta em uma linha JSON no stdout: <c>{"ok":true,"path":"..."}</c>, <c>{"ok":false,"cancelled":true}</c> ou
/// <c>{"ok":false,"error":"..."}</c>. Código de saída: 0 gravou, 1 erro, 2 cancelado.
/// Sem janela (<c>--no-ui</c>): converte direto com as opções já salvas; se o .ytt existe, só sobrescreve com <c>--overwrite</c>.
/// </summary>
public static class ExportMode
{
    public static int Run(string[] args, Stream? output = null)
    {
        output ??= Console.OpenStandardOutput();
        string Reply(JsonObject o)
        {
            string line = o.ToJsonString(new JsonSerializerOptions { Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping });
            byte[] bytes = new UTF8Encoding(false).GetBytes(line + "\n");
            output.Write(bytes, 0, bytes.Length);
            output.Flush();
            return line;
        }

        string? Opt(string name) { int i = Array.IndexOf(args, name); return i >= 0 && i + 1 < args.Length ? args[i + 1] : null; }
        int at = Array.IndexOf(args, "--export-ytt");
        string? ass = at >= 0 && at + 1 < args.Length && !args[at + 1].StartsWith("--") ? args[at + 1] : null;
        if (ass == null || !File.Exists(ass))
        {
            Reply(new JsonObject { ["ok"] = false, ["error"] = "arquivo .ass não encontrado: " + ass });
            return 1;
        }
        bool pt = !string.Equals(Opt("--lang"), "en", StringComparison.OrdinalIgnoreCase);
        try
        {
            var settings = AppSettings.Load();
            string optionsFile = Opt("--options") ?? YttExportSession.DefaultOptionsFile(settings);
            var session = YttExportSession.Open(Path.GetFullPath(ass), optionsFile);

            if (args.Contains("--no-ui"))
            {
                if (File.Exists(session.YttPath) && !args.Contains("--overwrite"))
                {
                    Reply(new JsonObject { ["ok"] = false, ["error"] = "o .ytt já existe: " + session.YttPath });
                    return 1;
                }
                session.Export();
                Reply(new JsonObject { ["ok"] = true, ["path"] = session.YttPath });
                return 0;
            }

            ApplicationConfiguration.Initialize();
#if NET9_0_OR_GREATER
#pragma warning disable WFO5001 // modo escuro do WinForms (experimental no .NET 9/10; não existe no .NET 8)
            if (string.Equals(Opt("--theme"), "dark", StringComparison.OrdinalIgnoreCase)) Application.SetColorMode(SystemColorMode.Dark);
#pragma warning restore WFO5001
#endif
            using var dlg = new ExportDialog(session, pt, Opt("--style"));
            if (Opt("--screenshot") is { } png)
            {
                dlg.SaveScreenshot(png);
                Reply(new JsonObject { ["ok"] = false, ["cancelled"] = true, ["screenshot"] = png });
                return 2;
            }
            if (dlg.ShowDialog() == DialogResult.OK)
            {
                Reply(new JsonObject { ["ok"] = true, ["path"] = session.YttPath });
                return 0;
            }
            Reply(new JsonObject { ["ok"] = false, ["cancelled"] = true });
            return 2;
        }
        catch (Exception e)
        {
            Reply(new JsonObject { ["ok"] = false, ["error"] = e.Message });
            return 1;
        }
    }
}
