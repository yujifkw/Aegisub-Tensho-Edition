# Gera os artefatos de uma versao em dist-build\out\ e, so com -Publish, cria o release (rascunho) no GitHub.
# Uso: powershell -ExecutionPolicy Bypass -File dist\release.ps1 -Version 0.1.1 [-ScriptsOnly] [-Notes "..." | -NotesFile notas.md] [-NotesEn "..." | -NotesEnFile notes.md] [-Publish]
#   -ScriptsOnly : so os .lua mudaram. Gera tensho-scripts-<v>.zip + latest.json e reaproveita o "setup" do latest.json anterior
#                  (dist-build\out\latest.json); nao gera instalador novo. Releases completos sempre usam o fork local.
#   -BaseUrl     : prefixo das URLs no latest.json (padrao: o release v<versao> no GitHub). Serve para testar com HTTP local.
#   -AllowDirty  : nao exige git limpo (so para testes locais; nao combina com -Publish).
#   -AppGuid     : AppId alternativo do instalador (builds de teste).
param(
  [Parameter(Mandatory = $true)][string]$Version,
  [switch]$ScriptsOnly,
  [string]$Notes = "",
  [string]$NotesEn = "",
  [string]$NotesFile = "",
  [string]$NotesEnFile = "",
  [switch]$Publish,
  [switch]$AllowDirty,
  [string]$BaseUrl = "",
  [string]$AppGuid = "",
  [string]$MinAuto = "",
  [string]$BackendDir = ""
)
$ErrorActionPreference = "Stop"
# aqui e nao no param: com -File o PowerShell 5.1 deixa $PSScriptRoot vazio nos valores padrao de um script com Parameter()
if (-not $BackendDir) { $BackendDir = "$PSScriptRoot\..\..\Tensho Scripts\Aegisub-TenshoScripts-Backend" }
$root = Split-Path -Parent $PSScriptRoot
$out = Join-Path $root "dist-build\out"
$stage = Join-Path $root "dist-build\stage"
$repo = "yujifkw/Aegisub-Tensho-Edition"
$utf8 = New-Object System.Text.UTF8Encoding($false)
$tag = "v$Version"

function Step($m) { Write-Host "`n== $m" -ForegroundColor Cyan }
function GitRun { & git -c safe.directory='*' -C $root @args; if ($LASTEXITCODE -ne 0) { throw "git $($args -join ' ') falhou" } }

# comparacao de versoes (1.2.3[-pre]): devolve >0 se a > b
function Compare-Ver([string]$a, [string]$b) {
  function Split-V($s) { $s = $s.TrimStart("v"); $p = $s.Split("-", 2); @{ core = [version]($p[0]); pre = $(if ($p.Count -gt 1) { $p[1] } else { "" }) } }
  $x = Split-V $a; $y = Split-V $b
  $c = $x.core.CompareTo($y.core)
  if ($c -ne 0) { return $c }
  if ($x.pre -eq $y.pre) { return 0 }
  if ($x.pre -eq "") { return 1 }
  if ($y.pre -eq "") { return -1 }
  return [string]::CompareOrdinal($x.pre, $y.pre)
}

if ($Version -notmatch '^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$') { throw "Versao invalida: $Version (use 1.2.3 ou 1.2.3-teste)" }
# notas em arquivo: sempre lidas como UTF-8 (o Get-Content do PowerShell 5.1 sem -Encoding le como ANSI e estraga acentos)
if ($NotesFile) { $Notes = [IO.File]::ReadAllText((Resolve-Path $NotesFile), [Text.Encoding]::UTF8) }
if ($NotesEnFile) { $NotesEn = [IO.File]::ReadAllText((Resolve-Path $NotesEnFile), [Text.Encoding]::UTF8) }
if ($Publish -and $AllowDirty) { throw "-Publish nao combina com -AllowDirty" }
if ($Publish -and $BaseUrl) { throw "-Publish nao combina com -BaseUrl" }

# ---- 1. conferencias --------------------------------------------------------
Step "Conferindo git e versao"
$dirty = (& git -c safe.directory='*' -C $root status --porcelain) | Out-String
if ($dirty.Trim() -and -not $AllowDirty) { throw "Git nao esta limpo; faca commit ou use -AllowDirty (so testes):`n$dirty" }
$tags = @(& git -c safe.directory='*' -C $root tag -l "v*")
$last = $null
foreach ($t in $tags) {
  if ($t -notmatch '^v\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$') { continue }
  if (-not $last -or (Compare-Ver $t $last) -gt 0) { $last = $t }
}
if ($last) {
  Write-Host "  ultimo release: $last"
  if ((Compare-Ver $Version $last) -le 0) { throw "A versao $Version precisa ser maior que o ultimo release ($last)" }
} else { Write-Host "  nenhum release anterior (tags v*)" }

# ---- 2. build ---------------------------------------------------------------
$build = Join-Path $PSScriptRoot "build.ps1"
$bargs = @{ Version = $Version; BackendDir = $BackendDir }
if ($AppGuid) { $bargs.AppGuid = $AppGuid }
if ($ScriptsOnly) { $bargs.NoSetup = $true } else { $bargs.AegisubSource = "local" }
Step "Build ($(if ($ScriptsOnly) { 'so scripts' } else { 'completo' }))"
& $build @bargs
if (-not $?) { throw "build.ps1 falhou" }
New-Item -ItemType Directory -Force $out | Out-Null

# ---- 3. artefatos -----------------------------------------------------------
Step "Pacotes e latest.json"
if (-not $BaseUrl) { $BaseUrl = "https://github.com/$repo/releases/download/$tag" }
$BaseUrl = $BaseUrl.TrimEnd("/")

function Pkg($file, $url, $ver) {
  $o = [ordered]@{}
  if ($ver) { $o["version"] = $ver }
  $o["url"] = $url
  $o["sha256"] = (Get-FileHash -Algorithm SHA256 -LiteralPath $file).Hash.ToLowerInvariant()
  $o["size"] = (Get-Item -LiteralPath $file).Length
  return $o
}

# zip de scripts: conteudo de stage\automation, com "/" nas entradas
$zip = Join-Path $out "tensho-scripts-$Version.zip"
Remove-Item $zip -ErrorAction SilentlyContinue
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$autoDir = Join-Path $stage "automation"
$za = [IO.Compression.ZipFile]::Open($zip, "Create")
try {
  foreach ($f in Get-ChildItem $autoDir -Recurse -File) {
    $rel = $f.FullName.Substring($autoDir.Length + 1).Replace("\", "/")
    [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($za, $f.FullName, $rel, [IO.Compression.CompressionLevel]::Optimal)
  }
} finally { $za.Dispose() }

$packages = [ordered]@{}
$files = @($zip)
if ($ScriptsOnly) {
  $prev = Join-Path $out "latest.json"
  if (-not (Test-Path $prev)) { throw "Release so de scripts precisa do latest.json anterior em $prev (gere antes o release completo)" }
  $pj = Get-Content $prev -Raw | ConvertFrom-Json
  if (-not $pj.packages.setup) { throw "O latest.json anterior nao tem pacote 'setup'" }
  $ps = [ordered]@{}
  $ps["version"] = $(if ($pj.packages.setup.version) { $pj.packages.setup.version } else { $pj.version })
  $ps["url"] = $pj.packages.setup.url; $ps["sha256"] = $pj.packages.setup.sha256; $ps["size"] = $pj.packages.setup.size
  $packages["setup"] = $ps
} else {
  $setup = Join-Path $out "AegisubTenshoEdition-$Version-setup.exe"
  if (-not (Test-Path $setup)) { throw "Instalador nao encontrado: $setup" }
  $packages["setup"] = Pkg $setup "$BaseUrl/$(Split-Path $setup -Leaf)" $Version
  # o -win10 e o mesmo programa: vai junto no release, mas a atualizacao automatica usa sempre o normal
  $setup10 = Join-Path $out "AegisubTenshoEdition-$Version-win10-setup.exe"
  if (-not (Test-Path $setup10)) { throw "Instalador do Windows 10 nao encontrado: $setup10" }
  $files = @($setup, $setup10, $zip)
}
$packages["scripts"] = Pkg $zip "$BaseUrl/$(Split-Path $zip -Leaf)" $Version

if (-not $NotesEn) { $NotesEn = $Notes }
$manifest = [ordered]@{
  version = $Version
  date = (Get-Date -Format "yyyy-MM-dd")
  notes_pt = $Notes
  notes_en = $NotesEn
}
if ($MinAuto) { $manifest["min_auto"] = $MinAuto }
$manifest["packages"] = $packages
$json = ($manifest | ConvertTo-Json -Depth 6)
$latest = Join-Path $out "latest.json"
[IO.File]::WriteAllText($latest, $json + "`n", $utf8)
[IO.File]::WriteAllText((Join-Path $out "latest-$Version.json"), $json + "`n", $utf8)
$files += $latest

Write-Host "`nArtefatos em ${out}:" -ForegroundColor Green
foreach ($f in $files) { Write-Host ("  {0} ({1:N1} MB)" -f (Split-Path $f -Leaf), ((Get-Item $f).Length / 1MB)) }
Write-Host "`nlatest.json:"; Write-Host $json

# ---- 4. publicar ------------------------------------------------------------
if (-not $Publish) {
  Write-Host "`nSem -Publish: nada foi publicado. Com -Publish eu faria:" -ForegroundColor Yellow
  Write-Host "  git tag $tag"
  Write-Host "  gh release create $tag --draft --repo $repo --title `"Aegisub Tensho Edition $Version`" --notes <notas> $((($files | ForEach-Object { Split-Path $_ -Leaf }) -join ' '))"
  Write-Host "  (o release fica como RASCUNHO; torna-lo publico e manual)"
  return
}

Step "Publicando (rascunho)"
if (-not (Get-Command gh -ErrorAction SilentlyContinue)) { throw "gh (GitHub CLI) nao encontrado" }
$sha = (& git -c safe.directory='*' -C $root rev-parse HEAD).Trim()
$ghArgs = @("release", "create", $tag, "--repo", $repo, "--draft", "--target", $sha,
  "--title", "Aegisub Tensho Edition $Version", "--notes", $(if ($Notes) { $Notes } else { "Aegisub Tensho Edition $Version" }))
& gh @ghArgs @files
if ($LASTEXITCODE -ne 0) { throw "gh release create falhou" }
GitRun tag $tag
Write-Host "Release $tag criado como rascunho. Revise no GitHub e publique manualmente." -ForegroundColor Green
