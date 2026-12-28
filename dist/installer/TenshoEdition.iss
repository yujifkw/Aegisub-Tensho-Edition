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

; Win10 (build.ps1 gera os dois): instalador com o sufixo -win10. O programa e o mesmo; muda so a ajuda com o WebView2,
; que no Windows 10 costuma faltar: em vez de so avisar, oferece abrir a pagina da Microsoft.
#ifdef Win10
  #define Sufixo "-win10"
  #define DoSistema " - Windows 10"
#else
  #define Sufixo ""
  #define DoSistema ""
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
OutputBaseFilename=AegisubTenshoEdition-{#AppVersion}{#Sufixo}-setup
Compression=lzma2/ultra
SolidCompression=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
; Windows 10 1809 (build 17763) e o WebView2 Evergreen mais antigo suportado; o .NET 10 pede 22H2 no Home/Pro
MinVersion=10.0.17763
UninstallDisplayIcon={app}\aegisub.exe
UninstallDisplayName=Aegisub Tensho Edition
; visual do Tensho: sempre escuro, mascote no Bem-vindo e na Conclusao. As imagens saem de arte\gerar.py
WizardStyle=modern dark windows11 hidebevels
WizardBackColor=#0a0a0c
WizardBackImageFile=arte\fundo.png
WizardImageFile=arte\lateral-164.png,arte\lateral-246.png,arte\lateral-328.png,arte\lateral-492.png
WizardSmallImageFile=arte\topo-58.png,arte\topo-87.png,arte\topo-116.png,arte\topo-174.png
DisableWelcomePage=no
LicenseFile={#StageDir}\licencas\Aegisub-LICENCE.txt
SetupIconFile=..\files\icons\aegisub-tensho.ico
; avisa o Explorer para recarregar os icones dos arquivos associados
ChangesAssociations=yes

[Languages]
Name: "brazilianportuguese"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "startmenu"; Description: "{cm:StartMenuShortcut}"; GroupDescription: "{cm:AdditionalIcons}"
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "arte\titulo.ttf"; Flags: dontcopy
Source: "arte\lateral-pe.png"; Flags: dontcopy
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
; Atualizacao pelo botao da barra do Aegisub: /RELAUNCH=aegisub reabre o Aegisub, com a legenda de /REOPEN="...".
Filename: "{app}\aegisub.exe"; Parameters: "{code:ReopenParams}"; WorkingDir: "{app}"; Flags: nowait skipifnotsilent runasoriginaluser; Check: RelaunchAegisub

[Messages]
brazilianportuguese.WelcomeLabel1=Aegisub Tensho Edition
english.WelcomeLabel1=Aegisub Tensho Edition
brazilianportuguese.WelcomeLabel2=O Aegisub feito para legendas de edits, AMVs e nerdcore no YouTube.%n%nVersão {#AppVersion}{#DoSistema}%n%nSe o Aegisub estiver aberto, salve o seu trabalho e feche antes de continuar.
english.WelcomeLabel2=The Aegisub made for subtitling YouTube edits, AMVs and nerdcore.%n%nVersion {#AppVersion}{#DoSistema}%n%nIf Aegisub is open, save your work and close it before you continue.
brazilianportuguese.FinishedHeadingLabel=Tudo pronto
english.FinishedHeadingLabel=All set

[CustomMessages]
brazilianportuguese.StartMenuShortcut=Criar atalho no Menu Iniciar
english.StartMenuShortcut=Create a Start Menu shortcut
brazilianportuguese.NoWebView2=O WebView2 Runtime não foi encontrado. Ele é necessário só para a janela de Preview YT (o Aegisub funciona normalmente sem ele).%n%nBaixe em: https://developer.microsoft.com/microsoft-edge/webview2/
english.NoWebView2=The WebView2 Runtime was not found. It is only needed for the Preview YT window (Aegisub works normally without it).%n%nDownload it at: https://developer.microsoft.com/microsoft-edge/webview2/
brazilianportuguese.GetWebView2=Falta um componente da Microsoft, o WebView2 Runtime. Sem ele a prévia do YouTube e a janela Legendas do YouTube não abrem; o resto do Aegisub funciona normalmente.%n%nAbrir a página da Microsoft para baixar? Lá, escolha Evergreen Bootstrapper.
english.GetWebView2=A Microsoft component is missing: the WebView2 Runtime. Without it the YouTube preview and the YouTube subtitles window will not open; the rest of Aegisub works normally.%n%nOpen the Microsoft page to download it? There, choose Evergreen Bootstrapper.
brazilianportuguese.AskPurge=Apagar também os seus dados (configuração, atalhos, catálogo, logs e backups) na pasta de instalação?%n%nEscolha Não para mantê-los.
english.AskPurge=Also delete your data (settings, hotkeys, catalog, logs and backups) in the install folder?%n%nChoose No to keep them.

[Code]
var
  ExistingInstall: Boolean;
  ArtFoot, BarFill: TBitmapImage;
  BarWidth: Integer;

// ---- icone na barra de tarefas ----
// O Inno roda o assistente de um arquivo .tmp, e barras alternativas (Smooth e outras) mostram o icone do arquivo, nao o
// da janela: aparece uma folha em branco. Com janela, o assistente roda de uma copia .exe dele mesmo e este processo so
// espera. Qualquer falha segue pelo caminho normal; no modo silencioso (atualizacao) nada disto acontece.
function InitializeSetup: Boolean;
var
  Exe: String;
  Code: Integer;
begin
  Result := True;
  if WizardSilent or (ExpandConstant('{param:ICONE|}') = '1') or (CompareText(ExtractFileExt(ParamStr(0)), '.tmp') <> 0) then
    exit;
  Exe := ChangeFileExt(ParamStr(0), '.exe');
  if FileExists(Exe) or not FileCopy(ParamStr(0), Exe, True) then
    exit;
  // o idioma ja foi escolhido: a copia nao pergunta de novo
  if Exec(Exe, GetCmdTail + ' /ICONE=1 /LANG=' + ActiveLanguage, '', SW_SHOWNORMAL, ewWaitUntilTerminated, Code) then
    Result := False;
  DeleteFile(Exe);
end;

// ---- visual: titulos na Montserrat, carregada so para este processo ----
function AddFontResourceEx(Name: String; Flags: LongWord; Reserved: LongWord): Integer;
  external 'AddFontResourceExW@gdi32.dll stdcall';

procedure TitleFont(L: TNewStaticText; Size: Integer);
begin
  L.Font.Name := 'Tensho Titulo';
  L.Font.Style := [];
  L.Font.Size := Size;
  L.Font.Color := $EEF2F4;   // #F4F2EE (BGR)
end;

// a arte lateral continua atras da faixa dos botoes
procedure AddArtFoot;
begin
  ExtractTemporaryFile('lateral-pe.png');
  ArtFoot := TBitmapImage.Create(WizardForm);
  ArtFoot.Parent := WizardForm;
  ArtFoot.Left := 0;
  ArtFoot.Top := WizardForm.OuterNotebook.Top + WizardForm.OuterNotebook.Height;
  ArtFoot.Width := WizardForm.WizardBitmapImage.Width;
  ArtFoot.Height := WizardForm.ClientHeight - ArtFoot.Top;
  ArtFoot.Stretch := True;
  ArtFoot.PngImage.LoadFromFile(ExpandConstant('{tmp}\lateral-pe.png'));
end;

// barra de progresso carmesim: a do tema e azul e nao aceita outra cor
function AddBar(Color: TColor): TBitmapImage;
begin
  Result := TBitmapImage.Create(WizardForm);
  Result.Parent := WizardForm.InstallingPage;
  Result.Left := WizardForm.ProgressGauge.Left;
  Result.Top := WizardForm.StatusLabel.Top + WizardForm.StatusLabel.Height + ScaleY(12);
  Result.Width := WizardForm.ProgressGauge.Width;
  Result.Height := ScaleY(6);
  Result.Stretch := True;
  Result.Bitmap.Width := 1;
  Result.Bitmap.Height := 1;
  Result.Bitmap.Canvas.Pixels[0, 0] := Color;
end;

procedure AddProgressBar;
begin
  AddBar($362C2C);              // trilho #2C2C36
  BarFill := AddBar($381DE1);   // #E11D38
  BarWidth := BarFill.Width;
  BarFill.Width := 0;
  WizardForm.ProgressGauge.Visible := False;
  WizardForm.FilenameLabel.Visible := False;
end;

procedure CurInstallProgressChanged(CurProgress, MaxProgress: Integer);
begin
  if (BarFill <> nil) and (MaxProgress > 0) then
    BarFill.Width := Round((1.0 * CurProgress / MaxProgress) * BarWidth);   // 1.0: sem ele a divisao e inteira
end;

procedure CurPageChanged(CurPageID: Integer);
begin
  if ArtFoot <> nil then
    ArtFoot.Visible := (CurPageID = wpWelcome) or (CurPageID = wpFinished);
end;

procedure InitializeWizard;
begin
  if WizardSilent then exit;
  try
    AddArtFoot;
    AddProgressBar;
    ExtractTemporaryFile('titulo.ttf');
    if AddFontResourceEx(ExpandConstant('{tmp}\titulo.ttf'), $10, 0) = 0 then exit;
  except
    exit;   // sem a fonte, os titulos ficam na fonte padrao
  end;
  TitleFont(WizardForm.WelcomeLabel1, 20);
  TitleFont(WizardForm.FinishedHeadingLabel, 20);
  TitleFont(WizardForm.PageNameLabel, 12);
  // a fonte e mais alta que a padrao: o titulo ganha altura e alinha com o texto de baixo
  WizardForm.PageNameLabel.Left := WizardForm.PageDescriptionLabel.Left;
  WizardForm.PageNameLabel.Top := ScaleY(10);
  WizardForm.PageNameLabel.Height := ScaleY(24);
  WizardForm.PageDescriptionLabel.Top := ScaleY(35);
end;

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

function RelaunchAegisub: Boolean;
begin
  Result := ExpandConstant('{param:RELAUNCH|}') = 'aegisub';
end;

function ReopenParams(Param: String): String;
begin
  Result := ExpandConstant('{param:REOPEN|}');
  if Result <> '' then Result := '"' + Result + '"';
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
#ifdef Win10
  Code: Integer;
#endif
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
#ifdef Win10
      if MsgBox(CustomMessage('GetWebView2'), mbConfirmation, MB_YESNO) = IDYES then
        ShellExec('open', 'https://developer.microsoft.com/microsoft-edge/webview2/', '', '', SW_SHOWNORMAL, ewNoWait, Code);
#else
      MsgBox(CustomMessage('NoWebView2'), mbInformation, MB_OK);
#endif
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
