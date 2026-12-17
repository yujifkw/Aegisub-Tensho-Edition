using System.Security.Cryptography;
using System.Text;
using TenshoEdition.Companion.Update;

namespace TenshoEdition.Companion;

internal static class Program
{
    [STAThread]
    private static int Main(string[] args)
    {
        // modo serviço do painel nativo do Aegisub: sem janela, sem mutex, sem WebView2
        if (args.Contains("--serve"))
            return TenshoEdition.Companion.Service.ServeMode.Run(Console.OpenStandardInput(), Console.OpenStandardOutput());

        // Exportar YTT (2.14): opções do YTSubConverter + .ytt ao lado do .ass; sem mutex nem WebView2
        if (args.Contains("--export-ytt"))
            return TenshoEdition.Companion.Service.ExportMode.Run(args);

        // modo de teste: atualiza sem janela, sem mutex e sem WebView2
        if (args.Contains("--apply-update-noninteractive"))
        {
            var settings = AppSettings.Load();
            var ctl = new UpdateController(InstallInfo.Detect(AppContext.BaseDirectory), settings);
            return ctl.RunHeadlessAsync().GetAwaiter().GetResult();
        }
        bool checkUpdates = args.Contains("--check-updates");

        // com TENSHO_SETTINGS_DIR (testes) os nomes mudam, para não esbarrar numa instância real aberta
        string suffix = "";
        if (AppPaths.TestRoot is { } tr)
            suffix = "." + Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(tr.ToLowerInvariant())))[..12];
        string mutexName = @"Local\TenshoPreview.Single" + suffix;
        string showName = @"Local\TenshoPreview.Show" + suffix;
        string checkName = @"Local\TenshoPreview.CheckUpdates" + suffix;

        using var mutex = new Mutex(true, mutexName, out bool first);
        if (!first)
        {
            // já aberto: só pede para a janela existente vir para frente
            // (evento nomeado em vez de reescrever command.json, para não atropelar um comando do Lua ainda não lido)
            try { EventWaitHandle.OpenExisting(checkUpdates ? checkName : showName).Set(); } catch { }
            return 0;
        }

        ApplicationConfiguration.Initialize();
        using var show = new EventWaitHandle(false, EventResetMode.AutoReset, showName);
        using var check = new EventWaitHandle(false, EventResetMode.AutoReset, checkName);
        var form = new MainForm(checkUpdates);
        var waiter = new Thread(() =>
        {
            while (show.WaitOne())
            {
                try { form.BeginInvoke(form.BringToFront2); } catch { return; }
            }
        }) { IsBackground = true };
        waiter.Start();
        var checker = new Thread(() =>
        {
            while (check.WaitOne())
            {
                try { form.BeginInvoke(form.CheckUpdatesNow); } catch { return; }
            }
        }) { IsBackground = true };
        checker.Start();
        Application.Run(form);
        return 0;
    }
}
