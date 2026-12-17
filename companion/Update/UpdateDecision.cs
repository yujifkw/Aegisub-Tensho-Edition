namespace TenshoEdition.Companion.Update;

public enum UpdateKind
{
    /// <summary>Nada a fazer.</summary>
    None,
    /// <summary>Só os .lua mudaram: zip copiado por cima de automation\.</summary>
    ScriptsOnly,
    /// <summary>Instalador completo.</summary>
    Full,
    /// <summary>Há versão nova, mas a instalada é antiga demais para atualizar sozinha (min_auto).</summary>
    Manual,
}

public sealed record UpdateDecision(UpdateKind Kind, AppVersion? NewVersion)
{
    public static UpdateDecision None { get; } = new(UpdateKind.None, null);

    /// <summary>Decide o tipo de atualização a partir do que está instalado e do manifesto.</summary>
    public static UpdateDecision Decide(AppVersion installed, AppVersion installedScripts, UpdateManifest m)
    {
        // versão do instalador completo: a do próprio pacote (release só de scripts reaproveita um setup antigo)
        var setupVersion = m.Setup?.Version ?? m.Version;
        UpdateKind kind;
        AppVersion? target;
        if (m.Setup != null && setupVersion > installed) { kind = UpdateKind.Full; target = m.Version; }
        else if (m.Scripts != null && (m.Scripts.Version ?? m.Version) > installedScripts) { kind = UpdateKind.ScriptsOnly; target = m.Scripts.Version ?? m.Version; }
        else return None;

        if (m.MinAuto != null && installed < m.MinAuto) return new UpdateDecision(UpdateKind.Manual, target);
        return new UpdateDecision(kind, target);
    }
}
