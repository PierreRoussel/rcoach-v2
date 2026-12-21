# Voix off d'un Short RCoach, de bout en bout : script.txt (« début|texte » par phrase) → piste WAV calée.
# Par défaut, la voix est celle de l'utilisateur, clonée en local (Chatterbox, GPU) à partir des références
# rangées HORS du dépôt dans %RCOACH_VOIX% ou %USERPROFILE%\tools\voix (voir README.md) :
#   6 prises par phrase (clone.py) → transcription (transcribe.ps1) → meilleure prise : texte, intonation,
#   variation de hauteur, durée (pick.py) → silences rognés, débit ×1,12, chaque phrase à son temps, mixage.
# -Segments <dossier> : réutilise des prises déjà choisies (segNN.wav) ; -Paul : voix Windows « Paul » (secours).
# Usage : powershell -ExecutionPolicy Bypass -File assets/play-store/source/petit-dej-voix/build-voice.ps1 `
#           [-Script autre\script.txt -Out assets\play-store\video\rcoach-xxx-voix.wav] [-Takes 6] [-Duration 32]
param([double]$Duration = 32, [string]$Rate = '0%', [string]$Pitch = '-10%',
  [double]$Tempo = 1.12, [string]$Script = '', [string]$Out = '', [string]$Segments = '', [switch]$Paul, [int]$Takes = 6,
  [string]$Ref = '', [string]$RefQuestion = '', [double]$Exaggeration = 0.55, [double]$Cfg = 0.5,
  [string]$Python = "$env:USERPROFILE\tools\chatterbox-venv\Scripts\python.exe")
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
# -Script / -Out : même chaîne pour une autre vidéo (ex. surcharge-voix\script.txt → rcoach-surcharge-voix.wav)
$scriptFile = if ($Script) { (Resolve-Path $Script).Path } else { Join-Path $here 'script.txt' }
$out = if ($Out) { $Out } else { Join-Path $here '..\..\video\rcoach-petit-dej-voix.wav' }
$work = Join-Path ([System.IO.Path]::GetTempPath()) ('rcoach-voix-' + [IO.Path]::GetFileNameWithoutExtension($out))
New-Item -ItemType Directory -Force $work | Out-Null
Get-ChildItem $work -Filter '*.wav' | Remove-Item -Force
Copy-Item $scriptFile (Join-Path $work 'script.txt') -Force

if ($Segments) {
  # Prises déjà choisies (clone.py --takes N, puis transcribe.ps1 et pick.py) : segNN.wav
  Get-ChildItem $Segments -Filter 'seg??.wav' | Copy-Item -Destination $work
} elseif ($Paul) {
  & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $here 'tts.ps1') -OutDir $work -Rate $Rate -Pitch $Pitch
} else {
  $takesDir = Join-Path $work 'prises'
  New-Item -ItemType Directory -Force $takesDir | Out-Null
  Get-ChildItem $takesDir -File | Remove-Item -Force
  $refArgs = @()
  if ($Ref) { $refArgs += @('--ref', (Resolve-Path $Ref).Path) }
  if ($RefQuestion) { $refArgs += @('--ref-question', (Resolve-Path $RefQuestion).Path) }
  & $Python (Join-Path $here 'clone.py') @refArgs --script $scriptFile --out $takesDir --takes $Takes --exaggeration $Exaggeration --cfg $Cfg
  if ($LASTEXITCODE) { throw "clonage échoué ($LASTEXITCODE)" }
  & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $here 'transcribe.ps1') -Dir $takesDir
  & $Python (Join-Path $here 'pick.py') $takesDir $scriptFile $Duration
  if ($LASTEXITCODE) { throw "choix des prises échoué ($LASTEXITCODE)" }
  Get-ChildItem $takesDir -Filter 'seg??.wav' | Copy-Item -Destination $work
}

$starts = Get-Content -Encoding UTF8 (Join-Path $work 'script.txt') | Where-Object { $_.Trim() } | ForEach-Object { [double]($_ -split '\|')[0] }
$inputs = @(); $chains = @(); $labels = ''
$trim = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse'
$segFiles = Get-ChildItem $work -Filter 'seg??.wav' | Sort-Object Name
for ($i = 0; $i -lt $segFiles.Count; $i++) {
  $inputs += @('-i', $segFiles[$i].FullName)
  $delay = [int]($starts[$i] * 1000)
  $fp = $segFiles[$i].FullName; $tmp = Join-Path $work 'trim.tmp.wav'
  & ffmpeg -loglevel error -y -i $fp -af $trim $tmp
  $len = [double](& ffprobe -v error -show_entries format=duration -of csv=p=0 $tmp)
  $next = if ($i + 1 -lt $segFiles.Count) { $starts[$i + 1] } else { $Duration }
  # Si la phrase déborde, on l'accélère légèrement (jusqu'à ×1,12, inaudible) plutôt que de la couper.
  # -Tempo : débit global (1,12 = 12 % plus vif, hauteur conservée), puis un peu plus si la phrase déborde encore.
  $segTempo = [math]::Min($Tempo * 1.1, [math]::Max($Tempo, $len / ($next - 0.1 - $starts[$i])))
  $len = $len / $segTempo
  $flag = if ($starts[$i] + $len -gt $next - 0.1) { '  << déborde sur la phrase suivante' } elseif ($segTempo -gt 1.001) { ('  (accélérée ×{0:N2})' -f $segTempo) } else { '' }
  Write-Output ('{0}  {1,5:N2} s → {2,5:N2} s (suivante à {3}){4}' -f $segFiles[$i].Name, $starts[$i], ($starts[$i] + $len), $next, $flag)
  $chains += "[${i}:a]silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,atempo=$($segTempo.ToString([Globalization.CultureInfo]::InvariantCulture)),aresample=44100,adelay=${delay}:all=1[s$i]"
  $labels += "[s$i]"
}
$filter = ($chains -join ';') + ";${labels}amix=inputs=$($segFiles.Count):normalize=0,equalizer=f=140:t=q:w=1.1:g=3,equalizer=f=3200:t=q:w=1.5:g=1.5,acompressor=threshold=-20dB:ratio=3:attack=5:release=120,apad,atrim=0:$Duration[v]"
& ffmpeg -loglevel error -y @inputs -filter_complex $filter -map '[v]' -ac 2 -ar 44100 $out
Write-Output ("ok : " + (Resolve-Path $out))
