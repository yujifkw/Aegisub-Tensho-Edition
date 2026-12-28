# Gera dist-build\out\AegisubTenshoEdition-<versao>-setup.exe do zero (idempotente).
# Uso: powershell -ExecutionPolicy Bypass -File dist\build.ps1 [-Version 0.1.0] [-BackendDir <pasta>]
#   -NoSetup : monta so o stage de scripts (sem renderer, companion nem instalador); usado por release.ps1 -ScriptsOnly.
#   Gera dois instaladores com o mesmo programa: o normal e o -win10 (ajuda a baixar o WebView2, que costuma faltar nele).
#   -AppGuid : troca o AppId do instalador (builds de teste, para nao colidir com uma instalacao real).
#   -AegisubSource zip|local : origem do Aegisub portatil. zip (padrao) = Migration Release 06 baixado;
#     local = o build do nosso fork (rode dist\build-aegisub.ps1 antes; usa dist-build\aegisub-build\aegisub-portable).
param(
  [string]$Version = "0.1.0",
  [switch]$NoSetup,
  [string]$AppGuid = "",
  [ValidateSet("zip", "local")][string]$AegisubSource = "zip",
  [string]$BackendDir = "$PSScriptRoot\..\..\Tensho Scripts\Aegisub-TenshoScripts-Backend",
  [string]$Iscc = "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe"
)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$build = Join-Path $root "dist-build"
$cache = Join-Path $build "cache"
$stage = Join-Path $build "stage"
$out = Join-Path $build "out"
$tag = "migration06-01"
$asset = "Windows.MSVC.Release.-.portable.zip"
$assetSize = 55842462
$raw = "https://raw.githubusercontent.com/arch1t3cht/Aegisub/$tag"
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Step($m) { Write-Host "`n== $m" -ForegroundColor Cyan }
function Run($exe, [string[]]$a) { & $exe @a; if ($LASTEXITCODE -ne 0) { throw "$exe falhou (codigo $LASTEXITCODE)" } }

New-Item -ItemType Directory -Force $cache, $out | Out-Null

# ---- 1. downloads (so se nao existirem) ------------------------------------
$localPortable = Join-Path $build "aegisub-build\aegisub-portable"
if ($AegisubSource -eq "zip") {
Step "Aegisub Migration Release 06 (zip portatil)"
$zip = Join-Path $cache $asset
if (-not (Test-Path $zip) -or (Get-Item $zip).Length -ne $assetSize) {
  Remove-Item $zip -ErrorAction SilentlyContinue
  if (Get-Command gh -ErrorAction SilentlyContinue) {
    Run gh @("release", "download", $tag, "-R", "arch1t3cht/Aegisub", "-p", $asset, "-D", $cache)
  } else {
    Run curl.exe @("-L", "-o", $zip, "https://github.com/arch1t3cht/Aegisub/releases/download/$tag/$asset")
  }
}
if ((Get-Item $zip).Length -ne $assetSize) { throw "Tamanho inesperado de $asset ($((Get-Item $zip).Length) != $assetSize)" }
foreach ($f in @(@("default_hotkey.json", "src/libresrc/default_hotkey.json"), @("LICENCE.txt", "LICENCE"))) {
  $dest = Join-Path $cache $f[0]
  if (-not (Test-Path $dest)) { Run curl.exe @("-sSfL", "-o", $dest, "$raw/$($f[1])") }
}
} else {
  Step "Aegisub do fork (build local)"
  if (-not (Test-Path (Join-Path $localPortable "aegisub.exe"))) { throw "Portatil local ausente em $localPortable (rode dist\build-aegisub.ps1)" }
  # o ninja atualiza aegisub-build\aegisub.exe, mas o portatil so muda com 'ninja win-portable':
  # sem esta checagem o instalador sai com o exe antigo (aconteceu no teste14)
  $builtExe = Join-Path $build "aegisub-build\aegisub.exe"
  if ((Test-Path $builtExe) -and ((Get-Item $builtExe).LastWriteTime -gt (Get-Item (Join-Path $localPortable "aegisub.exe")).LastWriteTime)) {
    throw "O portatil em $localPortable e mais antigo que $builtExe. Rode dist\build-aegisub.ps1 (ou 'ninja win-portable') antes."
  }
  # hotkey padrao e licenca vem do proprio fork, na mesma versao do exe
  Copy-Item (Join-Path $root "aegisub\src\libresrc\default_hotkey.json") (Join-Path $cache "default_hotkey.json") -Force
  Copy-Item (Join-Path $root "aegisub\LICENCE") (Join-Path $cache "LICENCE.txt") -Force
}

# ---- 2. stage: Aegisub portatil --------------------------------------------
Step "Montando stage"
if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
New-Item -ItemType Directory -Force $stage | Out-Null
if ($AegisubSource -eq "zip") {
$tmp = Join-Path $cache "extract"
if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
Expand-Archive -LiteralPath $zip -DestinationPath $tmp -Force
# o asset traz um zip dentro do zip
$inner = Get-ChildItem $tmp -Filter *.zip -Recurse | Select-Object -First 1
if ($inner) { Expand-Archive -LiteralPath $inner.FullName -DestinationPath (Join-Path $tmp "inner") -Force }
$exe = Get-ChildItem $tmp -Filter aegisub.exe -Recurse | Select-Object -First 1
if (-not $exe) { throw "aegisub.exe nao encontrado no zip" }
Copy-Item (Join-Path $exe.DirectoryName "*") $stage -Recurse -Force
Remove-Item $tmp -Recurse -Force
} else {
  Copy-Item (Join-Path $localPortable "*") $stage -Recurse -Force
}

# ---- 3. nosso conteudo -----------------------------------------------------
Step "Config, atalhos, marcador"
Copy-Item (Join-Path $PSScriptRoot "files\config.json") (Join-Path $stage "config.json") -Force
$hkArgs = @((Join-Path $PSScriptRoot "tools\build-hotkeys.mjs"), "--default", (Join-Path $cache "default_hotkey.json"), "--out", (Join-Path $stage "hotkey.json"))
if ($AegisubSource -eq "local") { $hkArgs += "--panel" }   # F5 = painel nativo do fork; no zip da Migration 06 continua a macro Preview YT
Run node $hkArgs
[IO.File]::WriteAllText((Join-Path $stage "tensho-edition.json"), "{`"version`": `"$Version`", `"scripts_version`": `"$Version`", `"channel`": `"stable`"}`n", $utf8)

Step "Scripts (loader, preview, modulos)"
$auto = Join-Path $stage "automation\autoload"
New-Item -ItemType Directory -Force $auto | Out-Null
Copy-Item (Join-Path $BackendDir "TenshoScripts_v2.1.1.lua") (Join-Path $auto "TenshoScripts.lua") -Force
Copy-Item (Join-Path $root "automation\tensho_preview.lua") $auto -Force
$mods = Join-Path $stage "automation\tensho"
foreach ($d in "core", "functions") {
  New-Item -ItemType Directory -Force (Join-Path $mods $d) | Out-Null
  Copy-Item (Join-Path $root "scripts\$d\*.lua") (Join-Path $mods $d) -Force
}
# tensho_versions.conf a partir dos cabecalhos "-- version:"
$lines = foreach ($f in Get-ChildItem $mods -Recurse -Filter *.lua | Sort-Object FullName) {
  $first = (Get-Content -LiteralPath $f.FullName -TotalCount 1 -Encoding UTF8)
  if ($first -notmatch '^\s*--\s*version:\s*(\S+)') { throw "Sem cabecalho de versao: $($f.FullName)" }
  $rel = $f.FullName.Substring($mods.Length + 1).Replace("\", "/")
  "$rel=$($Matches[1])"
}
[IO.File]::WriteAllText((Join-Path $mods "tensho_versions.conf"), (($lines -join "`n") + "`n"), $utf8)
$lines | ForEach-Object { Write-Host "  $_" }

if ($NoSetup) { Write-Host "`nOK: stage de scripts em $stage (sem instalador)" -ForegroundColor Green; return }

Step "Renderer + companion (self-contained)"
Push-Location (Join-Path $root "renderer")
try {
  if (-not (Test-Path node_modules)) { Run npm.cmd @("ci") }
  Run npm.cmd @("run", "build:app")
} finally { Pop-Location }
$comp = Join-Path $build "companion"
if (Test-Path $comp) { Remove-Item $comp -Recurse -Force }
Run dotnet @("publish", (Join-Path $root "companion"), "-c", "Release", "-r", "win-x64", "--self-contained", "true",
  "-p:DebugType=none", "-p:DebugSymbols=false", "-o", $comp)
if (-not (Test-Path (Join-Path $comp "app\index.html"))) { throw "app\index.html ausente no companion publicado" }
if (-not (Test-Path (Join-Path $comp "youtube-ui\index.html"))) { throw "youtube-ui\index.html ausente no companion publicado" }
# cliente do Google (Legendas do YouTube): com dist\youtube-client.json os usuarios so conectam o canal; sem ele, cada um importa o seu
$yt = Join-Path $PSScriptRoot "youtube-client.json"
if (Test-Path $yt) {
  if (-not (Get-Content $yt -Raw | ConvertFrom-Json).installed.client_id) { throw "dist\youtube-client.json nao e de um cliente 'App para computador'" }
  Copy-Item $yt $comp -Force
  Write-Host "  cliente do Google incluido"
}
Copy-Item $comp (Join-Path $stage "tensho\companion") -Recurse -Force
if ($AegisubSource -eq "local") {
  # painel nativo do fork: o WebView2 do proprio Aegisub carrega o renderer de ?data\tensho\renderer (host virtual tensho.preview)
  $rend = Join-Path $stage "tensho\renderer"
  New-Item -ItemType Directory -Force $rend | Out-Null
  Copy-Item (Join-Path $root "renderer\dist-app\*") $rend -Recurse -Force
  if (-not (Test-Path (Join-Path $rend "index.html"))) { throw "tensho\renderer\index.html ausente no stage" }
  # temas da interface (?data\tensho\themes\*.json): escuro, claro e o classico do Aegisub
  $themes = Join-Path $stage "tensho\themes"
  New-Item -ItemType Directory -Force $themes | Out-Null
  Copy-Item (Join-Path $PSScriptRoot "themes\*.json") $themes -Force
  foreach ($t in "tensho-escuro", "tensho-claro", "classico") {
    if (-not (Test-Path (Join-Path $themes "$t.json"))) { throw "tensho\themes\$t.json ausente no stage" }
  }
}

# icone dos arquivos .ass/.ssa (o instalador aponta o DefaultIcon para ca)
$icons = Join-Path $stage "tensho\icons"
New-Item -ItemType Directory -Force $icons | Out-Null
Copy-Item (Join-Path $PSScriptRoot "files\icons\ass.ico") $icons -Force

Step "Licencas e LEIA-ME"
$lic = Join-Path $stage "licencas"
New-Item -ItemType Directory -Force $lic | Out-Null
Copy-Item (Join-Path $cache "LICENCE.txt") (Join-Path $lic "Aegisub-LICENCE.txt") -Force
Copy-Item (Join-Path $root "third_party\YTSubConverter\LICENSE") (Join-Path $lic "YTSubConverter-LICENSE-MIT.txt") -Force
Copy-Item (Join-Path $root "aegisub\src\tensho\icons\LICENSE-tabler.txt") (Join-Path $lic "TablerIcons-LICENSE-MIT.txt") -Force
Copy-Item (Join-Path $root "renderer\src\fonts\LICENSE-Roboto-OFL.txt") $lic -Force
Copy-Item (Join-Path $root "renderer\src\fonts\LICENSE-CarroisGothicSC-OFL.txt") $lic -Force
Copy-Item (Join-Path $root "renderer\src\fonts\LICENSE-Montserrat-OFL.txt") $lic -Force
# textos LGPL/MPL/wxWindows/GPL (VSFilter) e NOTICE (pendencia da auditoria em docs/licencas.md)
Copy-Item (Join-Path $PSScriptRoot "files\licencas\*") $lic -Force
Copy-Item (Join-Path $PSScriptRoot "files\LEIA-ME.txt") $stage -Force

# ---- 4. instalador ---------------------------------------------------------
Step "Inno Setup"
if (-not (Test-Path $Iscc)) { throw "ISCC.exe nao encontrado em $Iscc" }
$isArgs = @("/Qp", "/DStageDir=$stage", "/DOutDir=$out", "/DAppVersion=$Version")
if ($AppGuid) { $isArgs += "/DAppGuid=$AppGuid" }
Run $Iscc ($isArgs + (Join-Path $PSScriptRoot "installer\TenshoEdition.iss"))
Run $Iscc ($isArgs + "/DWin10" + (Join-Path $PSScriptRoot "installer\TenshoEdition.iss"))
foreach ($s in "", "-win10") {
  $setup = Join-Path $out "AegisubTenshoEdition-$Version$s-setup.exe"
  Write-Host ("`nOK: {0} ({1:N1} MB)" -f $setup, ((Get-Item $setup).Length / 1MB)) -ForegroundColor Green
}
