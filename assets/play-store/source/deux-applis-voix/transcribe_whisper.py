"""Transcrit chaque prise segNN_tK.wav avec faster-whisper (modèle medium déjà en cache, hors ligne).
Plus fiable que la reconnaissance Windows (petit-dej-voix/transcribe.ps1) pour repérer mots coupés, répétés ou inventés.

Usage (Python système, où faster-whisper est installé) : python transcribe_whisper.py <dossier> [motif]
Sortie : <dossier>/asr.json { fichier: texte } — même format que petit-dej-voix/transcribe.ps1, lu par pick.py.
"""
import io
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from faster_whisper import WhisperModel


def load(path):
    """16 kHz mono float32 via ffmpeg (le décodeur PyAV installé ici est incompatible)."""
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", "16000", "-"],
                         check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32)


sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8")
d = Path(sys.argv[1])
pattern = sys.argv[2] if len(sys.argv) > 2 else "seg*_t*.wav"
model = WhisperModel("medium", device="cuda", compute_type="float16", local_files_only=True)
result = {}
for f in sorted(d.glob(pattern)):
    # Pas de prompt ni de contexte : on veut entendre ce qui est dit, pas ce qui devrait l'être.
    segments, _ = model.transcribe(load(f), language="fr", beam_size=5, condition_on_previous_text=False,
                                   vad_filter=False, temperature=0)
    result[f.name] = " ".join(s.text.strip() for s in segments)
    print(f"{f.name}: {result[f.name]}")
(d / "asr.json").write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")
