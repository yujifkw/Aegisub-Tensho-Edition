# Compila o Aegisub do fork (submodulo aegisub/) e gera o portatil em dist-build\aegisub-build\.
# Idempotente e retomavel: com o build ja configurado, so recompila. -Clean refaz do zero.
# Uso: powershell -ExecutionPolicy Bypass -File dist\build-aegisub.ps1 [-Clean] [-SkipTests] [-NoPortable]
# Saida: dist-build\aegisub-build\aegisub-portable\ (pasta) e Aegisub-<versao>-x64-portable.zip.
param(
  [switch]$Clean,
  [switch]$SkipTests,
  [switch]$NoPortable
)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$src = Join-Path $root "aegisub"
$build = Join-Path $root "dist-build"
$bdir = Join-Path $build "aegisub-build"
$cache = Join-Path $build "cache"
$times = [ordered]@{}

function Step($m) { Write-Host "`n== $m  [$(Get-Date -Format HH:mm:ss)]" -ForegroundColor Cyan }
function Run($exe, [string[]]$a) { & $exe @a; if ($LASTEXITCODE -ne 0) { throw "$exe falhou (codigo $LASTEXITCODE)" } }
function Timed($name, [scriptblock]$b) {
  $sw = [Diagnostics.Stopwatch]::StartNew()
  try { & $b } finally { $times[$name] = $sw.Elapsed; Write-Host ("  -> {0}: {1:hh\:mm\:ss}" -f $name, $sw.Elapsed) -ForegroundColor Yellow }
}

if (-not (Test-Path (Join-Path $src "meson.build"))) { throw "Submodulo aegisub/ ausente (git submodule update --init aegisub)" }
New-Item -ItemType Directory -Force $build, $cache | Out-Null

# ---- 1. ambiente do MSVC ----------------------------------------------------
Step "Ambiente do MSVC"
$vswhere = Join-Path ${env:ProgramFiles(x86)} "Microsoft Visual Studio\Installer\vswhere.exe"
if (-not (Test-Path $vswhere)) { throw "vswhere nao encontrado em $vswhere" }
$env:PATH = (Split-Path $vswhere) + ";" + $env:PATH   # o vcvars precisa achar o vswhere
$vs = & $vswhere -latest -prerelease -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
if (-not $vs) { throw "Visual Studio com as ferramentas C++ nao encontrado (vswhere -prerelease)" }
Write-Host "VS: $vs"
$vcvars = Join-Path $vs "VC\Auxiliary\Build\vcvars64.bat"
cmd /c "`"$vcvars`" >nul 2>&1 && set" | ForEach-Object {
  if ($_ -match '^([^=]+)=(.*)$') { Set-Item -Path "env:$($Matches[1])" -Value $Matches[2] }
}
if (-not (Get-Command cl.exe -ErrorAction SilentlyContinue)) { throw "cl.exe nao ficou no PATH apos o vcvars64" }

# PATH: CMake do VS, Scripts do pip (meson/ninja), msgfmt, e so entao o resto (o Strawberry Perl traz cmake/ninja antigos)
$vsCmake = Join-Path $vs "Common7\IDE\CommonExtensions\Microsoft\CMake\CMake\bin"
$pipScripts = Join-Path $env:APPDATA "Python\Python312\Scripts"
if (-not (Test-Path (Join-Path $vsCmake "cmake.exe"))) { throw "CMake do VS nao encontrado em $vsCmake" }
if (-not (Test-Path (Join-Path $pipScripts "meson.exe"))) { throw "meson.exe nao encontrado em $pipScripts (pip install --user meson ninja)" }

# O disco nao registra dono: sem isto o git (chamado pelo meson nos subprojetos) recusa os repositorios.
# Via variaveis de ambiente, sem tocar na config global do usuario.
$env:GIT_CONFIG_COUNT = "1"; $env:GIT_CONFIG_KEY_0 = "safe.directory"; $env:GIT_CONFIG_VALUE_0 = "*"

# msgfmt (gettext) para as traducoes, como no CI
$gettext = Join-Path $cache "gettext"
if (-not (Test-Path (Join-Path $gettext "bin\msgfmt.exe"))) {
  Step "Baixando gettext (msgfmt)"
  $zip = Join-Path $cache "gettext.zip"
  Remove-Item $zip -ErrorAction SilentlyContinue
  Run gh @("release", "download", "--repo", "mlocati/gettext-iconv-windows", "--pattern", "gettext*-static-64.zip", "--output", $zip)
  if (Test-Path $gettext) { Remove-Item $gettext -Recurse -Force }
  Expand-Archive -LiteralPath $zip -DestinationPath $gettext -Force
}
$env:PATH = "$vsCmake;$pipScripts;$(Join-Path $gettext 'bin');" + $env:PATH

$cm = (& cmake --version | Select-Object -First 1)
$nj = (& ninja --version)
$ms = (& meson --version)
Write-Host "cmake: $cm | ninja: $nj | meson: $ms | msgfmt: $((Get-Command msgfmt.exe).Source)"
if ((Get-Command cmake.exe).Source -notlike "$vsCmake*") { throw "cmake errado no PATH: $((Get-Command cmake.exe).Source)" }
if ([version]($cm -replace '[^0-9.]', '' -replace '^\.+', '') -lt [version]"3.31") { throw "CMake >= 3.31 e necessario (wxWidgets), achei: $cm" }
if ((Get-Command ninja.exe).Source -notlike "$pipScripts*") { throw "ninja errado no PATH: $((Get-Command ninja.exe).Source)" }

# SDK do WebView2 (painel Preview do YouTube): pacote NuGet Microsoft.Web.WebView2, so cabecalhos e a lib estatica.
# A versao precisa ser a mesma do companion (companion\TenshoPreview.csproj).
$wv2Version = "1.0.4402.50"
$wv2 = Join-Path $cache "webview2-$wv2Version"
if (-not (Test-Path (Join-Path $wv2 "build\native\x64\WebView2LoaderStatic.lib"))) {
  Step "Baixando o SDK do WebView2 $wv2Version (NuGet)"
  $nupkg = Join-Path $cache "webview2-$wv2Version.zip"
  Run curl.exe @("-sSfL", "-o", $nupkg, "https://www.nuget.org/api/v2/package/Microsoft.Web.WebView2/$wv2Version")
  if (Test-Path $wv2) { Remove-Item $wv2 -Recurse -Force }
  Expand-Archive -LiteralPath $nupkg -DestinationPath $wv2 -Force
  if (-not (Test-Path (Join-Path $wv2 "build\native\x64\WebView2LoaderStatic.lib"))) { throw "WebView2LoaderStatic.lib ausente em $wv2" }
}
$wv2Meson = $wv2 -replace '\\', '/'

# ---- 2. configurar ------------------------------------------------------------
if ($Clean -and (Test-Path $bdir)) { Step "Limpando $bdir"; Remove-Item $bdir -Recurse -Force }
if (-not (Test-Path (Join-Path $bdir "build.ninja"))) {
  Step "meson setup (baixa e configura os subprojetos)"
  Timed "configure" {
    if (Test-Path $bdir) { Remove-Item $bdir -Recurse -Force }
    Push-Location $src
    try {
      Run meson @("setup", $bdir,
        "-Dbuildtype=release",
        "-Ddefault_library=static",
        "--force-fallback-for=zlib,harfbuzz,freetype2,fribidi",
        "-Dfallback_nasm=true",
        "-Dfreetype2:harfbuzz=disabled",
        "-Dharfbuzz:freetype=disabled",
        "-Dharfbuzz:cairo=disabled",
        "-Dharfbuzz:glib=disabled",
        "-Dharfbuzz:gobject=disabled",
        "-Dharfbuzz:tests=disabled",
        "-Dharfbuzz:docs=disabled",
        "-Dfribidi:tests=false",
        "-Dfribidi:docs=false",
        "-Dlibass:fontconfig=disabled",
        "-Denable_update_checker=false",
        "-Dcredit=Tensho Edition",
        "-Dwebview2_sdk=$wv2Meson")
    } finally { Pop-Location }
  }
} else {
  Write-Host "Build ja configurado em $bdir (use -Clean para refazer)"
  # opcoes novas (ex.: webview2_sdk) entram sem refazer o build; sem mudanca, e um no-op rapido
  Run meson @("configure", $bdir, "-Dwebview2_sdk=$wv2Meson")
}

# ---- 3. compilar --------------------------------------------------------------
Step "meson compile"
Timed "compile" { Run meson @("compile", "-C", $bdir) }

# ---- 4. testes ----------------------------------------------------------------
if (-not $SkipTests) {
  Step "meson test --suite Aegisub"
  Timed "test" { Run meson @("test", "-C", $bdir, "--suite", "Aegisub", "--print-errorlogs") }
}

# ---- 5. portatil ----------------------------------------------------------------
if (-not $NoPortable) {
  Step "Dependencias do pacote (DependencyControl, VSFilter, dicionarios, VC++ redist)"
  Timed "deps" {
    # equivale ao inicio de tools\win-installer-setup.ps1, sem o 7z nem o Inno Setup
    $deps = Join-Path $bdir "installer-deps"
    New-Item -ItemType Directory -Force $deps | Out-Null
    $dc = Join-Path $deps "DependencyControl"
    if (-not (Test-Path (Join-Path $dc "automation\include\l0\DependencyControl.moon"))) {
      $z = Join-Path $cache "DependencyControl-v0.8.1.zip"
      if (-not (Test-Path $z)) { Run curl.exe @("-sSfL", "-o", $z, "https://github.com/TypesettingTools/DependencyControl/releases/download/v0.8.1/DependencyControl-v0.8.1.zip") }
      if (Test-Path $dc) { Remove-Item $dc -Recurse -Force }
      Expand-Archive -LiteralPath $z -DestinationPath $dc -Force
    }
    $vf = Join-Path $deps "VSFilter"
    if (-not (Test-Path (Join-Path $vf "x64\VSFilter.dll"))) {
      $a = Join-Path $cache "VSFilter.7z"
      if (-not (Test-Path $a)) {
        $rel = Invoke-RestMethod "https://api.github.com/repos/pinterf/xy-VSFilter/releases/latest"
        Run curl.exe @("-sSfL", "-o", $a, $rel.assets[0].browser_download_url)
      }
      if (Test-Path $vf) { Remove-Item $vf -Recurse -Force }
      New-Item -ItemType Directory -Force $vf | Out-Null
      Run "$env:SystemRoot\System32\tar.exe" @("-xf", $a, "-C", $vf)   # bsdtar le .7z
    }
    $rd = Join-Path $deps "VC_redist"
    New-Item -ItemType Directory -Force $rd | Out-Null
    if (-not (Test-Path (Join-Path $rd "VC_redist.x64.exe"))) { Run curl.exe @("-sSfL", "-o", (Join-Path $rd "VC_redist.x64.exe"), "https://aka.ms/vs/17/release/VC_redist.x64.exe") }
    $dd = Join-Path $deps "dictionaries"
    New-Item -ItemType Directory -Force $dd | Out-Null
    foreach ($e in "aff", "dic") {
      $f = Join-Path $dd "en_US.$e"
      if (-not (Test-Path $f)) { Run curl.exe @("-sSfL", "-o", $f, "https://raw.githubusercontent.com/TypesettingTools/Aegisub-dictionaries/master/dicts/en_US.$e") }
    }
  }
  Step "Traducoes + win-portable"
  Timed "portable" {
    Run meson @("compile", "-C", $bdir, "aegisub-gmo")
    Push-Location $bdir
    try { Run ninja @("win-portable") } finally { Pop-Location }
  }
  $pdir = Join-Path $bdir "aegisub-portable"
  if (-not (Test-Path (Join-Path $pdir "aegisub.exe"))) { throw "aegisub.exe ausente em $pdir" }
}

Step "Tempos"
$times.GetEnumerator() | ForEach-Object { "{0,-10} {1:hh\:mm\:ss}" -f $_.Key, $_.Value }
Write-Host "`nOK: $bdir" -ForegroundColor Green
