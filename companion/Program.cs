using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using TenshoEdition.Companion.Update;

namespace TenshoEdition.Companion;

internal static class Program
{
    [STAThread]
    private static int Main(string[] args)
    {
        CompanionLog.Write($"início: args=[{string.Join(" ", args)}] OS={RuntimeInformation.OSDescription} runtime={RuntimeInformation.FrameworkDescription}");
        AppDomain.CurrentDomain.UnhandledException += (_, e) =>
        {
            if (e.ExceptionObject is Exception ex) CompanionLog.Exception("unhandled", ex);
            else CompanionLog.Write("unhandled: " + e.ExceptionObject);
        };
        TaskScheduler.UnobservedTaskException += (_, e) =>
        {
            CompanionLog.Exception("unobserved task", e.Exception);
            e.SetObserved();
        };
        try
        {
            return RunCore(args);
        }
        catch (Exception e)
        {
            CompanionLog.Exception("fatal", e);
            return 1;
        }
    }

    private static int RunCore(string[] args)
    {
        // modo serviço do painel nativo do Aegisub: sem janela, sem mutex, sem WebView2
        if (args.Contains("--serve"))
        {
            try
            {
                int code = TenshoEdition.Companion.Service.ServeMode.Run(Console.OpenStandardInput(), Console.OpenStandardOutput());
                CompanionLog.Write("--serve encerrou com código " + code);
                return code;
            }
            catch (Exception e)
            {
                CompanionLog.Exception("--serve falhou", e);
                return 1;
            }
        }

        // Exportar YTT (2.14): opções do YTSubConverter + .ytt ao lado do .ass; sem mutex nem WebView2
        if (args.Contains("--export-ytt"))
            return TenshoEdition.Companion.Service.ExportMode.Run(args);

        // Legendas do YouTube: gerenciador das legendas dos canais conectados (janela e mutex próprios)
        if (args.Contains("--youtube"))
            return TenshoEdition.Companion.YouTube.YouTubeForm.Run(args);

        // botão "Atualizar" da barra do Aegisub: checa, baixa e instala; sem mutex nem WebView2
        if (TenshoEdition.Companion.Service.UpdateMode.Handles(args))
            return TenshoEdition.Companion.Service.UpdateMode.Run(args);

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

        Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);
        Application.ThreadException += (_, e) =>
        {
            CompanionLog.Exception("exceção na interface", e.Exception);
            try
            {
                MessageBox.Show("Ocorreu um erro inesperado no preview:\n" + e.Exception.Message +
                    "\n\nDetalhes em:\n" + CompanionLog.FilePath,
                    "Tensho Preview YT", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
            catch { }
        };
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
