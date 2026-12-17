using System.Globalization;

namespace TenshoEdition.Companion.Update;

/// <summary>O que o aviso da página mostra.</summary>
public sealed record UpdateBanner(bool Visible, string Text, string? Notes = null, bool CanApply = false, bool Busy = false,
    bool Error = false, string LaterLabel = "Depois");

/// <summary>Costura checagem, aviso e aplicação. Usada pela janela (aviso na página) e pelo modo sem janela (testes).</summary>
public sealed class UpdateController
{
    private readonly InstallInfo? _install;
    private readonly AppSettings _settings;
    private CheckResult? _last;
    private bool _busy;

    public UpdateController(InstallInfo? install, AppSettings settings) { _install = install; _settings = settings; }

    public bool Enabled => _install != null;
    public InstallInfo? Install => _install;
    public string ManifestUrl => string.IsNullOrWhiteSpace(_settings.UpdateManifestUrl) ? UpdateService.DefaultManifestUrl : _settings.UpdateManifestUrl!;

    private static bool Pt => CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "pt";

    public static string? PickNotes(UpdateManifest m, bool pt)
    {
        string? primary = pt ? m.NotesPt : m.NotesEn, other = pt ? m.NotesEn : m.NotesPt;
        return !string.IsNullOrWhiteSpace(primary) ? primary : (!string.IsNullOrWhiteSpace(other) ? other : null);
    }

    /// <summary>Passou o intervalo de 24 h desde a última checagem automática?</summary>
    public static bool AutoCheckDue(AppSettings s, DateTime nowUtc) =>
        s.AutoCheckUpdates && (s.LastUpdateCheck is not DateTime last || nowUtc - last >= TimeSpan.FromHours(24));

    /// <summary>Consulta o manifesto. <paramref name="manual"/> mostra o resultado mesmo sem novidade e ignora o "Depois".</summary>
    public async Task<UpdateBanner?> CheckAsync(bool manual, CancellationToken ct = default)
    {
        if (_install == null)
            return manual ? new UpdateBanner(true, "Atualizações indisponíveis: este programa não está rodando de uma instalação do Aegisub Tensho Edition.", LaterLabel: "OK") : null;
        try
        {
            _last = await UpdateService.CheckAsync(_install, ManifestUrl, ct);
            _settings.LastUpdateCheck = DateTime.UtcNow;
            _settings.Save();
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            UpdateService.Log("checagem falhou: " + e.Message);
            return manual ? new UpdateBanner(true, "Não foi possível verificar atualizações: " + e.Message, Error: true, LaterLabel: "OK") : null;
        }

        var d = _last.Decision;
        UpdateService.Log($"checagem: instalada {_install.Version} (scripts {_install.ScriptsVersion}), publicada {_last.Manifest.Version}, decisão {d.Kind}");
        string? notes = PickNotes(_last.Manifest, Pt);
        switch (d.Kind)
        {
            case UpdateKind.None:
                return manual ? new UpdateBanner(true, $"Aegisub Tensho Edition {_install.Version} está atualizado.", LaterLabel: "OK") : null;
            case UpdateKind.Manual:
                return new UpdateBanner(true, $"Aegisub Tensho Edition {d.NewVersion} disponível, mas esta versão ({_install.Version}) precisa ser atualizada manualmente: baixe o instalador na página de releases.", notes, LaterLabel: "OK");
            default:
                if (!manual && _settings.DismissedUpdate == d.NewVersion!.Text) return null;
                string kind = d.Kind == UpdateKind.ScriptsOnly ? " (só os scripts)" : "";
                return new UpdateBanner(true, $"Aegisub Tensho Edition {d.NewVersion} disponível{kind}.", notes, CanApply: true);
        }
    }

    /// <summary>"Depois": esconde o aviso até sair uma versão mais nova.</summary>
    public void Dismiss()
    {
        if (_last?.Decision.NewVersion is { } v) { _settings.DismissedUpdate = v.Text; _settings.Save(); }
    }

    /// <summary>
    /// Aplica a atualização que o usuário aceitou. <paramref name="report"/> recebe os avisos; <paramref name="exitApp"/> é
    /// chamado depois de iniciar o instalador completo (o companion precisa sair para não travar os arquivos).
    /// </summary>
    public async Task ApplyAsync(Action<UpdateBanner> report, Action exitApp, bool relaunch, CancellationToken ct = default)
    {
        if (_install == null || _last == null || _busy) return;
        var d = _last.Decision;
        if (d.Kind is not (UpdateKind.ScriptsOnly or UpdateKind.Full)) return;
        _busy = true;
        string ver = d.NewVersion!.Text;
        try
        {
            if (d.Kind == UpdateKind.Full)
            {
                var running = UpdateService.RunningAegisubInside(_install.AppRoot);
                if (running.Count > 0)
                {
                    UpdateService.Log($"atualização completa adiada: aegisub.exe aberto na instalação (PID {string.Join(",", running)})");
                    report(new UpdateBanner(true, "Feche o Aegisub Tensho Edition (a janela do Aegisub desta instalação) e clique em Atualizar de novo. O Aegisub instalado em outro lugar não é afetado.",
                        _last == null ? null : PickNotes(_last.Manifest, Pt), CanApply: true));
                    return;
                }
            }
            var pkg = d.Kind == UpdateKind.Full ? _last.Manifest.Setup! : _last.Manifest.Scripts!;
            report(new UpdateBanner(true, $"Baixando {ver}… 0%", Busy: true, CanApply: true));
            int lastPct = -1;
            var progress = new Progress<double>(p =>
            {
                int pct = (int)(p * 100);
                if (pct == lastPct) return;
                lastPct = pct;
                report(new UpdateBanner(true, $"Baixando {ver}… {pct}%", Busy: true, CanApply: true));
            });
            string file = await UpdateService.DownloadAsync(pkg, _last.LocalOrigin, progress, ct);

            if (d.Kind == UpdateKind.ScriptsOnly)
            {
                report(new UpdateBanner(true, "Aplicando os scripts…", Busy: true, CanApply: true));
                string backup = await Task.Run(() => UpdateService.ApplyScripts(_install, file, d.NewVersion!), ct);
                UpdateService.Log($"scripts atualizados para {ver}; backup em {backup}");
                report(new UpdateBanner(true, $"Scripts atualizados para {ver}. Recarregue os scripts no Aegisub (Automação > Recarregar) ou reinicie o Aegisub.", LaterLabel: "OK"));
            }
            else
            {
                int pid = UpdateService.LaunchSetup(_install, file, relaunch);
                UpdateService.Log($"instalador {ver} iniciado (PID {pid}); companion encerrando");
                report(new UpdateBanner(true, "Instalando… esta janela vai fechar.", Busy: true));
                exitApp();
            }
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            UpdateService.Log("atualização falhou: " + e.Message);
            report(new UpdateBanner(true, "Falha na atualização: " + e.Message, Error: true, CanApply: true, LaterLabel: "Fechar"));
        }
        finally { _busy = false; }
    }

    /// <summary>Modo de teste (--apply-update-noninteractive): checa e aplica sem janela. Códigos: 0 ok/nada, 1 erro, 2 Aegisub aberto.</summary>
    public async Task<int> RunHeadlessAsync()
    {
        if (_install == null) { UpdateService.Log("headless: fora de uma instalação"); return 1; }
        var b = await CheckAsync(manual: true);
        if (_last == null) { UpdateService.Log("headless: " + b?.Text); return 1; }
        if (_last.Decision.Kind is not (UpdateKind.ScriptsOnly or UpdateKind.Full)) { UpdateService.Log("headless: nada a aplicar (" + _last.Decision.Kind + ")"); return 0; }
        int code = 0;
        await ApplyAsync(x =>
        {
            if (x.Error) code = 1;
            else if (x.Text.StartsWith("Feche")) code = 2;
            UpdateService.Log("headless: " + x.Text);
        }, () => { }, relaunch: false);
        return code;
    }
}
