# Voix off des Shorts RCoach (voix clonée de l'utilisateur)

Chaîne locale, sans service en ligne : **Chatterbox multilingue** (Resemble AI, licence MIT) sur le GPU de la machine.
Elle sert à toutes les vidéos courtes : `breakfast-duel-video.mjs`, `overload-video.mjs`, et les suivantes.

## Prérequis (machine de l'utilisateur)

| Élément | Emplacement |
|---|---|
| Python + Chatterbox 0.1.7, PyTorch 2.9.1 CUDA 12.8 | `%USERPROFILE%\tools\chatterbox-venv` |
| Poids du modèle (v2, ~3 Go) | cache Hugging Face (`~/.cache/huggingface`) |
| **Voix de l'utilisateur** | `%RCOACH_VOIX%`, sinon `%USERPROFILE%\tools\voix` |
| ffmpeg, reconnaissance vocale Windows fr-FR | installés |

**La voix ne va jamais dans git** : quelques secondes suffisent à cloner une voix. `.gitignore` bloque
`*.m4a` et les WAV de voix. Les références utilisées :

- `v2_ref-dynamique.wav` : passage le plus vivant de l'enregistrement expressif (phrases affirmatives) ;
- `v2_ref-question.wav` : passage « Attends, tu crois vraiment… ? » (phrases qui finissent par « ? ») ;
- `v2_voix.m4a`, `v1_voix.m4a` : enregistrements d'origine.

Le modèle copie surtout le ton des **6 premières secondes** d'une référence, et le timbre des 10 premières.

## Faire la voix off d'une vidéo

1. Écris `script.txt` : une phrase par ligne, `début en secondes|texte`. Phrases courtes, écrites pour l'oral.
   `<sub alias='R coach'>RCoach</sub>` force une prononciation (aussi `Sikal` pour Ciqual, `R P E`…).
2. Une commande :

   ```powershell
   powershell -ExecutionPolicy Bypass -File assets/play-store/source/petit-dej-voix/build-voice.ps1 -Script <dossier>\script.txt -Out assets\play-store\video\rcoach-<nom>-voix.wav
   ```

   Elle génère 6 prises par phrase, les transcrit, garde la meilleure (texte fidèle, intonation montante sur
   les questions, variation de hauteur, durée qui tient avant la phrase suivante), puis monte la piste :
   silences rognés, débit ×1,12, chaque phrase à son temps, légère chaleur et compression.
   La sortie liste chaque phrase avec son début, sa fin et « déborde » si elle chevauche la suivante.
3. Le script vidéo mixe ce WAV avec la musique s'il existe (voir `VOICE_FILE` dans `*-video.mjs`).

Réglages validés à l'écoute par l'utilisateur : poids T3 **v2**, cfg 0,5, exaggeration 0,55, temperature 0,6,
débit ×1,12, références v2 (« réglage E »). Ne pas les changer sans nouveau test d'écoute.

## Reprendre une phrase

`clone.py --script une-ligne.txt --out <dossier> --takes 12 --seed 40`, puis `transcribe.ps1 -Dir <dossier>`,
`pick.py <dossier> <script-avec-la-ligne-suivante> <durée>`, et copie la prise retenue en `segNN.wav` dans le
dossier des prises. Remonte ensuite la piste avec `build-voice.ps1 -Segments <dossier des prises>`.
`pick.py` écrit `takes_scored.json` (score, montée en demi-tons, variation, transcription) pour comparer.

## Limites connues

- Personne ne peut juger la voix à l'oreille dans cette chaîne : la reconnaissance Windows est approximative
  (elle déforme « granola », « RCoach », « Ciqual »). L'utilisateur doit écouter avant de publier.
- Chatterbox ajoute parfois un bruit après la phrase : `silencedetect` puis couper la prise à la fin de la parole.
- « reps » et les sigles se prononcent mal : préférer « répétitions », ou un alias.
- Toutes les sorties portent le filigrane inaudible Perth de Resemble AI.

## Fichiers

| Fichier | Rôle |
|---|---|
| `clone.py` | génère les prises (références par défaut : dossier voix) |
| `transcribe.ps1` | transcription Windows fr-FR de chaque prise → `asr.json` |
| `pick.py` | score et choix de la meilleure prise par phrase |
| `build-voice.ps1` | chaîne complète et mixage de la piste |
| `tts.ps1` | voix Windows « Paul » (secours, `-Paul`) |
| `texte-a-enregistrer.md`, `texte-expressif.md` | textes pour enregistrer une référence |
| `script.txt` | voix off de « Granola ou croissant ? » |
