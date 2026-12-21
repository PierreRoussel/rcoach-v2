param([string]$Dir)
# Transcrit chaque prise segNN_tK.wav avec la reconnaissance vocale française de Windows (locale),
# pour repérer les prises où un mot manque, est coupé ou répété. Sortie : JSON { fichier: texte }.
Add-Type -AssemblyName System.Speech
$culture = [System.Globalization.CultureInfo]::new('fr-FR')
$result = [ordered]@{}
foreach ($f in Get-ChildItem $Dir -Filter 'seg*_t*.wav' | Sort-Object Name) {
  $pcm = Join-Path $env:TEMP ('asr-' + $f.Name)
  & ffmpeg -loglevel error -y -i $f.FullName -ar 16000 -ac 1 -sample_fmt s16 -af 'apad=pad_dur=0.6' $pcm
  $engine = New-Object System.Speech.Recognition.SpeechRecognitionEngine($culture)
  $engine.LoadGrammar((New-Object System.Speech.Recognition.DictationGrammar))
  $engine.SetInputToWaveFile($pcm)
  $words = @()
  while ($true) {
    try { $r = $engine.Recognize() } catch { break }
    if ($null -eq $r) { break }
    $words += $r.Text
  }
  $engine.Dispose()
  Remove-Item $pcm -Force
  $result[$f.Name] = ($words -join ' ')
}
$result | ConvertTo-Json | Out-File -Encoding utf8 (Join-Path $Dir 'asr.json')
