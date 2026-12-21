# Voix off du Short « Surcharge progressive » : synthèse locale (voix Windows « Paul »),
# silences rognés, chaque phrase placée à son temps de début (script.txt : « début|texte »),
# légère chaleur dans les graves, puis piste unique de 32 s.
# Usage : powershell -ExecutionPolicy Bypass -File assets/play-store/source/surcharge-voix/build-voice.ps1
param([double]$Duration = 32, [string]$Rate = '0%', [string]$Pitch = '-10%')
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
$out = Join-Path $here '..\..\video\rcoach-surcharge-voix.wav'
$work = Join-Path ([System.IO.Path]::GetTempPath()) 'rcoach-surcharge-voix'
New-Item -ItemType Directory -Force $work | Out-Null
Get-ChildItem $work -Filter '*.wav' | Remove-Item -Force
Copy-Item (Join-Path $here 'script.txt') (Join-Path $work 'script.txt') -Force

& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $here 'tts.ps1') -OutDir $work -Rate $Rate -Pitch $Pitch

$starts = Get-Content -Encoding UTF8 (Join-Path $work 'script.txt') | Where-Object { $_.Trim() } | ForEach-Object { [double]($_ -split '\|')[0] }
$inputs = @(); $chains = @(); $labels = ''
$segments = Get-ChildItem $work -Filter 'seg??.wav' | Sort-Object Name
for ($i = 0; $i -lt $segments.Count; $i++) {
  $inputs += @('-i', $segments[$i].FullName)
  $delay = [int]($starts[$i] * 1000)
  $chains += "[${i}:a]silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,aresample=44100,adelay=${delay}:all=1[s$i]"
  $labels += "[s$i]"
}
$filter = ($chains -join ';') + ";${labels}amix=inputs=$($segments.Count):normalize=0,equalizer=f=140:t=q:w=1.1:g=3,equalizer=f=3200:t=q:w=1.5:g=1.5,acompressor=threshold=-20dB:ratio=3:attack=5:release=120,apad,atrim=0:$Duration[v]"
& ffmpeg -loglevel error -y @inputs -filter_complex $filter -map '[v]' -ac 2 -ar 44100 $out
Write-Output ("ok : " + (Resolve-Path $out))
