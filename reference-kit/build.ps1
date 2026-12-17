# Gera o kit de calibração: calibracao.ass, calibracao.ytt e out\calibracao.mp4.
# Uso: .\reference-kit\build.ps1 [-StyleOptions E:\Subs\StyleOptions.xml]
param(
    [string]$StyleOptions = ""
)
$ErrorActionPreference = "Stop"
$kit  = $PSScriptRoot
$root = Split-Path $kit -Parent
New-Item -ItemType Directory -Force (Join-Path $kit "out") | Out-Null

# 1) Legenda
python -I (Join-Path $kit "make_ass.py")
if ($LASTEXITCODE -ne 0) { throw "make_ass.py falhou" }

# 2) YTT pela biblioteca do YTSubConverter (mesma saída do exe oficial)
$proj = Join-Path $root "spikes\ytsc-lib"
dotnet build $proj -c Release -v q -nologo | Out-Null
if ($LASTEXITCODE -ne 0) { throw "build do ytsc-lib falhou" }
$dll = Join-Path $proj "bin\Release\net10.0\ytsc-lib.dll"
$args2 = @((Join-Path $kit "calibracao.ass"), (Join-Path $kit "calibracao.ytt"))
if ($StyleOptions) { $args2 += @("--style-options", $StyleOptions) }
dotnet $dll @args2
if ($LASTEXITCODE -ne 0) { throw "conversão falhou" }

# 3) Vídeo 1920x1080, 30 fps, 84 s: fundo cinza médio com grade de 120 px,
#    faixa de degradê escuro→claro embaixo (legibilidade de texto escuro),
#    número da cena, tempo e frame impressos no vídeo.
$dur  = 84
$font = "C\:/Windows/Fonts/consola.ttf"
$vf = "[0:v][1:v]overlay=x=0:y=1000," + (@(
    "drawgrid=w=120:h=120:t=1:c=white@0.25",
    "drawgrid=w=960:h=540:t=3:c=white@0.5",
    "drawtext=fontfile='$font':text='CENA %{eif\:trunc(t/4)+1\:d}':x=w-tw-30:y=280:fontsize=44:fontcolor=white:box=1:boxcolor=black@0.6:boxborderw=10",
    "drawtext=fontfile='$font':text='%{pts\:hms}  f%{frame_num}':x=w-tw-30:y=340:fontsize=28:fontcolor=white:box=1:boxcolor=black@0.6:boxborderw=8"
) -join ",") + "[v]"
$out = Join-Path $kit "out\calibracao.mp4"
ffmpeg -hide_banner -loglevel error -y `
    -f lavfi -i "color=c=0x777777:s=1920x1080:r=30:d=$dur" `
    -f lavfi -i "gradients=s=1920x80:c0=black:c1=white:x0=0:y0=40:x1=1919:y1=40:nb_colors=2:speed=0:r=30:d=$dur" `
    -f lavfi -i "anullsrc=r=48000:cl=stereo" `
    -filter_complex $vf -map "[v]" -map 2:a -t $dur `
    -c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p -c:a aac -b:a 64k -shortest $out
if ($LASTEXITCODE -ne 0) { throw "ffmpeg falhou" }
Write-Host "ok: $out"
