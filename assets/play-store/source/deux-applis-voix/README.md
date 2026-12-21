# Voix off féminine synthétique — Short « Une appli au lieu de deux »

Voix retenue : **E** — Chatterbox multilingue (Resemble AI, MIT, local, GPU) avec pour référence la voix
Piper `fr_FR-siwis`, elle-même apprise sur un corpus public de synthèse vocale (SIWIS, enregistré par une
comédienne professionnelle, CC BY 4.0). Aucune voix n'est clonée hors de ce cadre de licence. Toutes les sorties Chatterbox portent le filigrane inaudible Perth de Resemble AI.
La vidéo n'a pas de musique : bruitages synthétisés par `../deux-applis-sfx.mjs`.

## Fichiers

| Fichier | Rôle |
|---|---|
| `script.txt` | Voix off, « début (s)\|texte », calée sur le montage de 22 s |
| `sample.txt` | Phrase des échantillons `_voix-feminine-A…E.wav` |
| `ref.txt` | Deux phrases neutres servant de référence |
| `ref-siwis.wav` | `ref.txt` dit par Piper `fr_FR-siwis-medium` (référence de la voix E) |
| `ref-feminine-A.wav`, `ref-feminine-B.wav` | Références des candidates A et B (voix intégrée de Chatterbox féminisée) |
| `voice.py` | Chatterbox : voix intégrée (sans `--ref`) ou référence **synthétique** (`--ref`) |
| `transcribe_whisper.py` | Transcription faster-whisper medium, hors ligne (remplace `petit-dej-voix/transcribe.ps1`, trop approximatif) |
| `pick.py` | Copie de `petit-dej-voix/pick.py` : meilleure prise par phrase |
| `trim_tail.py` | Coupe chaque prise après son dernier mot (Chatterbox laisse parfois un souffle ou un marmonnement) |
| `measure.py` | Durée, hauteur (F0) et niveaux |
| `build-voice.ps1`, `tts.ps1` | Chaîne de `petit-dej-voix/` (sortie et dossier de travail changés, `-Ref` → `voice.py`) |

## Régénérer

Python Chatterbox : `C:\Users\leobr\tools\chatterbox-venv\Scripts\python.exe` (`$CB`).
Python système (faster-whisper) : `C:\Users\leobr\AppData\Local\Python\pythoncore-3.14-64\python.exe` (`$PY`).
Piper 1.9.2 (`piper-tts`, GPL-3.0) : `C:\Users\leobr\tools\piper-venv`, voix
`C:\Users\leobr\tools\piper-voices\fr_FR-siwis-medium\` (téléchargées le 18/12/2026 avec l'accord de l'utilisateur).

1. Référence (déjà fournie, `ref-siwis.wav`) : texte de `ref.txt` sans le préfixe « 0| », envoyé à
   `piper-venv\Scripts\python.exe -m piper -m fr_FR-siwis-medium.onnx -f ref-siwis.wav` avec `PYTHONUTF8=1`
   (sinon les accents sont cassés).
2. Prises : `$CB voice.py --ref ref-siwis.wav --out takes --takes 6` (poids T3 v2, cfg 0,5, exaggeration 0,55, temperature 0,6).
3. `$PY transcribe_whisper.py takes`, `$CB pick.py takes script.txt 22`, puis `$PY trim_tail.py takes`.
   Prise imposée à la main : phrase 2 = `seg01_t4` (intonation de question).
4. `powershell -ExecutionPolicy Bypass -File build-voice.ps1 -Segments takes -Duration 22` → `video/rcoach-deux-applis-voix.wav` (débit ×1,12).
5. Si une phrase change de longueur, relever les nouveaux temps des mots (faster-whisper, `word_timestamps=True`)
   et mettre à jour `V` dans `deux-applis-video.mjs` : animations et bruitages sont calés sur ces mots.
6. `node assets/play-store/source/deux-applis-video.mjs` (régénère aussi `rcoach-deux-applis-sfx.wav`).

Candidates A et B (non retenues) : `$CB voice.py --out ref --script ref.txt --takes 4` (voix intégrée, sans `--ref`),
puis `ffmpeg -i ref/seg00_t3.wav -i ref/seg01_t2.wav -filter_complex "[0:a]atrim=end=5.2[a];[a][1:a]concat=n=2:v=0:a=1,asetrate=24000*1.15,aresample=24000,rubberband=pitch=1.30:formant=preserved:tempo=0.8696,silenceremove=start_periods=1:start_threshold=-45dB" ref-feminine-A.wav`
(B : `asetrate` ×1,10, `pitch` 1,25, `tempo` 0,9091).

## Candidates (même phrase, ×1,12, −16 LUFS visé, crête −1,5 dBFS)

| Échantillon | Voix | F0 médiane | Transcription Whisper |
|---|---|---|---|
| `_voix-feminine-A.wav` | Voix intégrée Chatterbox, référence française féminisée forte (×1,15 formants, ×1,50 hauteur) | 204 Hz | exacte |
| `_voix-feminine-B.wav` | Même chose, féminisation douce (×1,10, ×1,375) | 213 Hz | exacte |
| `_voix-feminine-C.wav` | Voix intégrée Chatterbox brute | 216 Hz sur cette prise, mais 131 Hz sur la référence d'origine et 138–150 Hz sur d'autres prises : genre instable | exacte |
| `_voix-feminine-D.wav` | Piper `fr_FR-siwis-medium` direct | 203 Hz | exacte |
| `_voix-feminine-E.wav` (**retenue**) | Chatterbox, référence = voix siwis dite par Piper | 235 Hz (215–236 sur 6 prises) | exacte sur 6 prises sur 6 |

Repères mesurés : voix clonée masculine des Shorts précédents 138–139 Hz ; voix de femme adulte ≈ 165–255 Hz.

## Licences et provenance

- **Chatterbox** (code et poids) : MIT, Resemble AI — https://huggingface.co/ResembleAI/chatterbox ; usage commercial permis.
  La fiche ne documente pas l'origine de la voix intégrée (`conds.pt`) ; elle indique que les exemples de voix viennent
  de données librement disponibles sur Internet. La voix intégrée a été fortement transformée (hauteur et formants) avant usage.
- **Piper `fr_FR-siwis`** : jeu de données SIWIS, CC BY 4.0 (usage commercial permis ; attribution requise et mention
  de modification) — https://huggingface.co/rhasspy/piper-voices/blob/main/fr/fr_FR/siwis/medium/MODEL_CARD,
  https://datashare.ed.ac.uk/handle/10283/2353. Enregistré par une comédienne professionnelle pour un corpus de synthèse.
  Le modèle est affiné à partir du modèle anglais `hifi_tts_92` (lectrice 92 du jeu Hi-Fi TTS, d'après la fiche).
  Moteur Piper : GPL-3.0 (ne s'applique pas à l'audio produit).
  Attribution à mettre dans la description (voix E publiée) : « Voix de synthèse dérivée de la
  SIWIS French Speech Synthesis Database (CC BY 4.0), modifiée. »
- Option la plus naturelle : une femme consentante enregistre ~30–45 s avec `../petit-dej-voix/texte-a-enregistrer.md`
  (consentement écrit pour l'usage publicitaire), puis `voice.py --ref son-enregistrement.wav`.
