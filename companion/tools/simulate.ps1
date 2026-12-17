<#
 Faz o papel do Lua do Aegisub: grava live.ass e command.json na pasta de troca
 (%APPDATA%\TenshoEdition\preview), sempre via .tmp + rename.
 Uso: simulate.ps1 -Cmd open|update|seek [-Ass arquivo.ass] [-Video arquivo.mp4] [-Ms 30000] [-Fps 29.97]
#>
param(
    [ValidateSet('open', 'update', 'seek')][string]$Cmd = 'open',
    [string]$Ass,
    [string]$Video,
    [Nullable[double]]$Ms = $null,
    [Nullable[double]]$Fps = $null
)
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
if (-not $Ass) { $Ass = Join-Path $repo 'reference-kit\calibracao.ass' }
if (-not $Video -and $Cmd -ne 'update') { $Video = Join-Path $repo 'reference-kit\out\calibracao.mp4' }
$dir = Join-Path $env:APPDATA 'TenshoEdition\preview'
New-Item -ItemType Directory -Force $dir | Out-Null

function Write-Atomic([string]$name, [byte[]]$bytes) {
    $final = Join-Path $dir $name
    [IO.File]::WriteAllBytes("$final.tmp", $bytes)
    Move-Item -Force "$final.tmp" $final
}

Write-Atomic 'live.ass' ([IO.File]::ReadAllBytes((Resolve-Path $Ass)))
$cmdObj = [ordered]@{
    seq   = [long]([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds())
    cmd   = $Cmd
    video = $(if ($Video -and $Cmd -ne 'update') { (Resolve-Path $Video).Path } else { '' })
    ms    = $Ms
    fps   = $Fps
    frame = $null
}
$json = $cmdObj | ConvertTo-Json -Compress
Write-Atomic 'command.json' ([Text.UTF8Encoding]::new($false).GetBytes($json))
Write-Output $json
