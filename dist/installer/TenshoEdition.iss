; Instalador do Aegisub Tensho Edition. Compilado por dist\build.ps1:
;   ISCC /DStageDir=<stage> /DOutDir=<out> /DAppVersion=0.1.0 TenshoEdition.iss
#ifndef AppVersion
  #define AppVersion "0.1.0"
#endif
#ifndef StageDir
  #error Defina /DStageDir=<pasta com o conteudo ja montado>
#endif
#ifndef OutDir
  #define OutDir "."
#endif

; VersionInfoVersion so aceita numeros (1.2.3): corta o sufixo de pre-release (0.1.1-teste -> 0.1.1)
#define DashPos Pos("-", AppVersion)
#if DashPos > 0
  #define NumVersion Copy(AppVersion, 1, DashPos - 1)
#else
  #define NumVersion AppVersion
#endif

; GUID do AppId. So muda em builds de teste (build.ps1 -AppGuid), para nao se confundir com uma instalacao real.
#ifndef AppGuid
  #define AppGuid "6F1A3C52-8E4D-4B97-A1D0-7C2E9B5F3A18"
#endif

[Setup]
AppId={{{#AppGuid}}
AppName=Aegisub Tensho Edition
AppVersion={#AppVersion}
AppVerName=Aegisub Tensho Edition {#AppVersion}
AppPublisher=Tensho Edition
VersionInfoVersion={#NumVersion}
DefaultDirName={localappdata}\Programs\Aegisub Tensho Edition
DefaultGroupName=Aegisub Tensho Edition
UsePreviousAppDir=yes
PrivilegesRequired=lowest
DisableProgramGroupPage=yes
OutputDir={#OutDir}
OutputBaseFilename=AegisubTenshoEdition-{#AppVersion}-setup
Compression=lzma2/ultra
SolidCompression=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
; Windows 10 1809 (build 17763) e o WebView2 Evergreen mais antigo suportado; o .NET 10 pede 22H2 no Home/Pro
MinVersion=10.0.17763
UninstallDisplayIcon={app}\aegisub.exe
UninstallDisplayName=Aegisub Tensho Edition
WizardStyle=modern
LicenseFile={#StageDir}\licencas\Aegisub-LICENCE.txt
SetupIconFile=..\files\icons\aegisub-tensho.ico
; avisa o Explorer para recarregar os icones dos arquivos associados
ChangesAssociations=yes

[Languages]
Name: "brazilianportuguese"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "startmenu"; Description: "Criar atalho no Menu Iniciar / Create a Start Menu shortcut"; GroupDescription: "{cm:AdditionalIcons}"
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
; config.json e hotkey.json: so se nao existirem (preserva a personalizacao do usuario).
; uninsneveruninstall: quem decide apagar e a pergunta do desinstalador.
Source: "{#StageDir}\config.json"; DestDir: "{app}"; Flags: onlyifdoesntexist uninsneveruninstall
Source: "{#StageDir}\hotkey.json"; DestDir: "{app}"; Flags: onlyifdoesntexist uninsneveruninstall
; todo o resto e sempre sobrescrito
Source: "{#StageDir}\*"; DestDir: "{app}"; Excludes: "config.json,hotkey.json"; Flags: ignoreversion recursesubdirs createallsubdirs

[Registry]
; Tipos de legenda. Tudo em HKA (HKCU nesta instalacao por usuario), que tem prioridade sobre o HKLM:
; assim os .ass voltam a ter icone mesmo quando um Aegisub antigo deixou .ass apontando para um tipo apagado.
Root: HKA; Subkey: "Software\Classes\AegisubTensho.ASS"; ValueType: string; ValueData: "Legenda ASS (Aegisub Tensho Edition)"; Flags: uninsdeletekey
Root: HKA; Subkey: "Software\Classes\AegisubTensho.ASS\DefaultIcon"; ValueType: string; ValueData: "{app}\tensho\icons\ass.ico,0"
Root: HKA; Subkey: "Software\Classes\AegisubTensho.ASS\shell\open\command"; ValueType: string; ValueData: """{app}\aegisub.exe"" ""%1"""
Root: HKA; Subkey: "Software\Classes\AegisubTensho.SSA"; ValueType: string; ValueData: "Legenda SSA (Aegisub Tensho Edition)"; Flags: uninsdeletekey
Root: HKA; Subkey: "Software\Classes\AegisubTensho.SSA\DefaultIcon"; ValueType: string; ValueData: "{app}\tensho\icons\ass.ico,0"
Root: HKA; Subkey: "Software\Classes\AegisubTensho.SSA\shell\open\command"; ValueType: string; ValueData: """{app}\aegisub.exe"" ""%1"""
Root: HKA; Subkey: "Software\Classes\.ass"; ValueType: string; ValueData: "AegisubTensho.ASS"; Flags: uninsdeletevalue
Root: HKA; Subkey: "Software\Classes\.ass"; ValueType: string; ValueName: "PerceivedType"; ValueData: "text"
Root: HKA; Subkey: "Software\Classes\.ass\OpenWithProgids"; ValueType: string; ValueName: "AegisubTensho.ASS"; ValueData: ""; Flags: uninsdeletevalue
Root: HKA; Subkey: "Software\Classes\.ssa"; ValueType: string; ValueData: "AegisubTensho.SSA"; Flags: uninsdeletevalue
Root: HKA; Subkey: "Software\Classes\.ssa\OpenWithProgids"; ValueType: string; ValueName: "AegisubTensho.SSA"; ValueData: ""; Flags: uninsdeletevalue
; "Abrir com": nome amigavel e tipos suportados
Root: HKA; Subkey: "Software\Classes\Applications\aegisub.exe"; ValueType: string; ValueName: "FriendlyAppName"; ValueData: "Aegisub Tensho Edition"; Flags: uninsdeletekey
Root: HKA; Subkey: "Software\Classes\Applications\aegisub.exe\shell\open\command"; ValueType: string; ValueData: """{app}\aegisub.exe"" ""%1"""
Root: HKA; Subkey: "Software\Classes\Applications\aegisub.exe\SupportedTypes"; ValueType: string; ValueName: ".ass"; ValueData: ""
Root: HKA; Subkey: "Software\Classes\Applications\aegisub.exe\SupportedTypes"; ValueType: string; ValueName: ".ssa"; ValueData: ""
Root: HKA; Subkey: "Software\Classes\Applications\aegisub.exe\SupportedTypes"; ValueType: string; ValueName: ".srt"; ValueData: ""

[UninstallDelete]
; o handoff nao consumido nunca deve sobreviver a desinstalacao
Type: files; Name: "{app}\installer_config.json"

[Icons]
Name: "{autoprograms}\Aegisub Tensho Edition"; Filename: "{app}\aegisub.exe"; WorkingDir: "{app}"; Tasks: startmenu
Name: "{autodesktop}\Aegisub Tensho Edition"; Filename: "{app}\aegisub.exe"; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
Filename: "{app}\aegisub.exe"; Description: "{cm:LaunchProgram,Aegisub Tensho Edition}"; Flags: nowait postinstall skipifsilent

; Atualizacao pelo companion (silenciosa): reabre o companion no fim quando ele pede com /RELAUNCH=1.
Filename: "{app}\tensho\companion\TenshoPreview.exe"; Flags: nowait skipifnotsilent; Check: RelaunchRequested

[CustomMessages]
brazilianportuguese.NoWebView2=O WebView2 Runtime nao foi encontrado. Ele e necessario so para a janela de Preview YT (o Aegisub funciona normalmente sem ele).%n%nBaixe em: https://developer.microsoft.com/microsoft-edge/webview2/
english.NoWebView2=The WebView2 Runtime was not found. It is only needed for the Preview YT window (Aegisub works normally without it).%n%nDownload it at: https://developer.microsoft.com/microsoft-edge/webview2/
brazilianportuguese.AskPurge=Apagar tambem os seus dados (configuracao, atalhos, catalogo, logs e backups) na pasta de instalacao?%n%nEscolha Nao para mante-los.
english.AskPurge=Also delete your data (settings, hotkeys, catalog, logs and backups) in the install folder?%n%nChoose No to keep them.

[Code]
var
  ExistingInstall: Boolean;

function WebView2Installed: Boolean;
var
  pv: String;
begin
  Result := False;
  if RegQueryStringValue(HKLM64, 'SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}', 'pv', pv) or
     RegQueryStringValue(HKLM64, 'SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}', 'pv', pv) or
     RegQueryStringValue(HKLM32, 'SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}', 'pv', pv) or
     RegQueryStringValue(HKCU, 'Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}', 'pv', pv) then
    Result := (pv <> '') and (pv <> '0.0.0.0');
end;

function RelaunchRequested: Boolean;
begin
  Result := ExpandConstant('{param:RELAUNCH|}') = '1';
end;

function SelectedAppLanguage: String;
begin
  if ExpandConstant('{language}') = 'english' then
    Result := 'en_US'
  else
    Result := 'pt_BR';
end;

// ---- automacoes de um Aegisub antigo ----
// Copia uma vez (marcador em tensho\) os scripts de %APPDATA%\Aegisub\automation (autoload e include) para o Edition,
// sem sobrescrever nada e sem trazer o loader antigo do TenshoScripts nem o preview antigo, que o Edition ja tem.
function SkipOldScript(const Name: String): Boolean;
var
  n: String;
begin
  n := Lowercase(Name);
  Result := (Pos('tenshoscripts', n) = 1) or (Pos('tenshodev', n) = 1) or (n = 'tensho_preview.lua');
end;

procedure CopyTreeKeep(const Src, Dst: String);
var
  fr: TFindRec;
begin
  if not DirExists(Src) then exit;
  ForceDirectories(Dst);
  if FindFirst(Src + '\*', fr) then
  try
    repeat
      if (fr.Name = '.') or (fr.Name = '..') then continue;
      if (fr.Attributes and FILE_ATTRIBUTE_DIRECTORY) <> 0 then
        CopyTreeKeep(Src + '\' + fr.Name, Dst + '\' + fr.Name)
      // mesmo nome com outra extensao (.lua/.moon) = versao antiga de um script que o Edition ja traz
      else if (not SkipOldScript(fr.Name)) and (not FileExists(Dst + '\' + fr.Name)) and
              (not FileExists(Dst + '\' + ChangeFileExt(fr.Name, '.lua'))) and
              (not FileExists(Dst + '\' + ChangeFileExt(fr.Name, '.moon'))) then
        FileCopy(Src + '\' + fr.Name, Dst + '\' + fr.Name, True);
    until not FindNext(fr);
  finally
    FindClose(fr);
  end;
end;

procedure ImportOldAutomation;
var
  old, marker: String;
begin
  marker := ExpandConstant('{app}\tensho\automacoes-importadas.txt');
  if FileExists(marker) then exit;
  old := ExpandConstant('{userappdata}\Aegisub\automation');
  CopyTreeKeep(old + '\autoload', ExpandConstant('{app}\automation\autoload'));
  CopyTreeKeep(old + '\include', ExpandConstant('{app}\automation\include'));
  SaveStringToFile(marker, 'Automacoes de ' + old + ' importadas (sem sobrescrever).', False);
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  Handoff: String;
  HandoffPath: String;
begin
  HandoffPath := ExpandConstant('{app}\installer_config.json');
  if CurStep = ssInstall then
  begin
    // config.json ainda e o da instalacao anterior neste passo
    ExistingInstall := FileExists(ExpandConstant('{app}\config.json'));
    DeleteFile(HandoffPath);
  end;

  if CurStep = ssPostInstall then
  begin
    ImportOldAutomation;
    // upgrade silencioso preserva inclusive o idioma; instalacao nova tambem funciona sem assistente
    if (not ExistingInstall) or (not WizardSilent) then
    begin
      if ExistingInstall then
        Handoff := FmtMessage('{"App": {"Language": "%1"}}', [SelectedAppLanguage])
      else
        Handoff := FmtMessage('{"App": {"Auto": {"Check For Updates": false}, "First Start": false, "Language": "%1"}}', [SelectedAppLanguage]);
      SaveStringToFile(HandoffPath, Handoff, False);
    end;

    if (not WizardSilent) and (not WebView2Installed) then
      MsgBox(CustomMessage('NoWebView2'), mbInformation, MB_OK);
  end;
end;

function PurgeRequested: Boolean;
begin
  // unins000.exe /PURGE=1 apaga sem perguntar (util em scripts); em modo silencioso nao pergunta e mantem os dados
  if ExpandConstant('{param:PURGE|}') = '1' then
    Result := True
  else if UninstallSilent then
    Result := False // desinstalação silenciosa preserva os dados do usuário
  else
    Result := MsgBox(CustomMessage('AskPurge'), mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES;
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usPostUninstall then
  begin
    if PurgeRequested then
      DelTree(ExpandConstant('{app}'), True, True, True)
    else
      RemoveDir(ExpandConstant('{app}')); // so some se ficou vazia
  end;
end;
