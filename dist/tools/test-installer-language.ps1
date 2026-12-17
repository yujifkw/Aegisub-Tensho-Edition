# Testa o handoff de idioma com AppId e pastas isolados, sem executar o Aegisub.
# Uso: powershell -ExecutionPolicy Bypass -File dist\tools\test-installer-language.ps1
param(
  [string]$Iscc = "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe",
  [string]$WorkRoot = ""
)
$ErrorActionPreference = "Stop"
$dist = Split-Path -Parent $PSScriptRoot
$iss = Join-Path $dist "installer\TenshoEdition.iss"
$utf8 = New-Object System.Text.UTF8Encoding($false)
if (-not (Test-Path -LiteralPath $Iscc)) { throw "ISCC.exe nao encontrado em $Iscc" }
if (-not $WorkRoot) { $WorkRoot = [IO.Path]::GetTempPath() }
$testRoot = Join-Path $WorkRoot ("tensho-installer-language-" + [guid]::NewGuid().ToString("N"))
$stage = Join-Path $testRoot "stage"
$out = Join-Path $testRoot "out"
$enDir = Join-Path $testRoot "install-en"
$ptDir = Join-Path $testRoot "install-pt"
$setup = $null
$success = $false

function Assert-True([bool]$Condition, [string]$Message) {
  if (-not $Condition) { throw $Message }
}

function Invoke-TestSetup([string]$Dir, [string]$Language, [string]$LogName) {
  $setupArgs = @(
    "/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART", "/SP-", "/NOICONS",
    "/LANG=$Language", "/DIR=`"$Dir`"", "/LOG=`"$(Join-Path $testRoot $LogName)`""
  )
  $process = Start-Process -FilePath $script:setup -ArgumentList $setupArgs -Wait -PassThru
  if ($process.ExitCode -ne 0) { throw "Instalador de teste falhou ($($process.ExitCode)): $Language em $Dir" }
}

function Get-Handoff([string]$Dir) {
  $path = Join-Path $Dir "installer_config.json"
  Assert-True (Test-Path -LiteralPath $path) "Handoff ausente em $Dir"
  return Get-Content -LiteralPath $path -Raw | ConvertFrom-Json
}

function Assert-FreshHandoff([string]$Dir, [string]$Language) {
  $handoff = Get-Handoff $Dir
  Assert-True ($handoff.App.Language -eq $Language) "Idioma incorreto em ${Dir}: $($handoff.App.Language)"
  Assert-True ($handoff.App.'First Start' -eq $false) "First Start nao foi desativado em $Dir"
  Assert-True ($handoff.App.Auto.'Check For Updates' -eq $false) "Check For Updates nao foi desativado em $Dir"
}

function Invoke-TestUninstall([string]$Dir, [string]$LogName) {
  $uninstaller = Get-ChildItem -LiteralPath $Dir -Filter "unins*.exe" -File | Select-Object -First 1
  Assert-True ($null -ne $uninstaller) "Desinstalador de teste ausente em $Dir"
  $uninstallArgs = @("/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART", "/LOG=`"$(Join-Path $testRoot $LogName)`"")
  $process = Start-Process -FilePath $uninstaller.FullName -ArgumentList $uninstallArgs -Wait -PassThru
  if ($process.ExitCode -ne 0) { throw "Desinstalador de teste falhou ($($process.ExitCode)): $Dir" }
}

New-Item -ItemType Directory -Force (Join-Path $stage "licencas"), $out | Out-Null
try {
  $baseConfig = Get-Content -LiteralPath (Join-Path $dist "files\config.json") -Raw | ConvertFrom-Json
  Assert-True ($baseConfig.App.'First Start' -eq $true) "config.json base precisa ter First Start=true"
  Assert-True ($baseConfig.App.Language -eq "") "config.json base precisa ter Language vazio"

  # Stage minimo: o instalador e real, mas nao ha Aegisub nem companion para executar.
  Copy-Item -LiteralPath (Join-Path $dist "files\config.json") -Destination (Join-Path $stage "config.json")
  [IO.File]::WriteAllText((Join-Path $stage "hotkey.json"), "{}`n", $utf8)
  [IO.File]::WriteAllText((Join-Path $stage "aegisub.exe"), "executavel ficticio para teste`n", $utf8)
  [IO.File]::WriteAllText((Join-Path $stage "licencas\Aegisub-LICENCE.txt"), "licenca ficticia para teste`n", $utf8)

  $appGuid = [guid]::NewGuid().ToString().ToUpperInvariant()
  $version = "0.2.0-testeidioma"
  & $Iscc @("/Qp", "/DStageDir=$stage", "/DOutDir=$out", "/DAppVersion=$version", "/DAppGuid=$appGuid", $iss)
  if ($LASTEXITCODE -ne 0) { throw "ISCC falhou ($LASTEXITCODE)" }
  $script:setup = Join-Path $out "AegisubTenshoEdition-$version-setup.exe"
  Assert-True (Test-Path -LiteralPath $script:setup) "Instalador de teste nao foi gerado"

  Write-Host "1/4 instalacao nova em ingles"
  Invoke-TestSetup $enDir "english" "fresh-en.log"
  Assert-FreshHandoff $enDir "en_US"

  Write-Host "2/4 upgrade silencioso preserva config, hotkeys e remove handoff antigo"
  $configPath = Join-Path $enDir "config.json"
  $hotkeyPath = Join-Path $enDir "hotkey.json"
  $configBytes = $utf8.GetBytes("{`"App`":{`"Language`":`"pt_BR`",`"Custom`":`"mantem`"}}`r`n")
  $hotkeyBytes = [byte[]](0, 1, 2, 3, 254, 255)
  [IO.File]::WriteAllBytes($configPath, $configBytes)
  [IO.File]::WriteAllBytes($hotkeyPath, $hotkeyBytes)
  Invoke-TestSetup $enDir "english" "silent-upgrade-en.log"
  Assert-True (-not (Test-Path -LiteralPath (Join-Path $enDir "installer_config.json"))) "Upgrade silencioso gerou handoff"
  Assert-True ([Convert]::ToBase64String([IO.File]::ReadAllBytes($configPath)) -eq [Convert]::ToBase64String($configBytes)) "config.json mudou no upgrade silencioso"
  Assert-True ([Convert]::ToBase64String([IO.File]::ReadAllBytes($hotkeyPath)) -eq [Convert]::ToBase64String($hotkeyBytes)) "hotkey.json mudou no upgrade silencioso"

  Write-Host "3/4 instalacao nova em portugues"
  Invoke-TestSetup $ptDir "brazilianportuguese" "fresh-pt.log"
  Assert-FreshHandoff $ptDir "pt_BR"

  Write-Host "4/4 desinstalacao remove handoff nao consumido"
  $ptHandoff = Join-Path $ptDir "installer_config.json"
  Invoke-TestUninstall $ptDir "uninstall-pt.log"
  $deadline = [DateTime]::UtcNow.AddSeconds(15)
  while ((Test-Path -LiteralPath $ptHandoff) -and ([DateTime]::UtcNow -lt $deadline)) { Start-Sleep -Milliseconds 100 }
  Assert-True (-not (Test-Path -LiteralPath $ptHandoff)) "Desinstalacao deixou handoff em $ptDir"

  $success = $true
  Write-Host "OK: idioma, upgrade silencioso e limpeza do handoff validados." -ForegroundColor Green
} finally {
  # Remove somente os desinstaladores e arquivos do AppId/pastas temporarios criados aqui.
  foreach ($dir in @($enDir, $ptDir)) {
    if (Test-Path -LiteralPath $dir) {
      $uninstaller = Get-ChildItem -LiteralPath $dir -Filter "unins*.exe" -File -ErrorAction SilentlyContinue | Select-Object -First 1
      if ($uninstaller) { Start-Process -FilePath $uninstaller.FullName -ArgumentList @("/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART") -Wait }
    }
  }
  if ($success) {
    Remove-Item -LiteralPath $testRoot -Recurse -Force -ErrorAction SilentlyContinue
  } else {
    Write-Warning "Artefatos e logs do teste mantidos em $testRoot"
  }
}
