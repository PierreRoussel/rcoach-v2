"""Coupe chaque prise choisie (segNN.wav) juste après son dernier mot, repéré par faster-whisper.

Chatterbox laisse parfois, après la phrase, un souffle ou un marmonnement que le rognage des silences
(-45 dB) garde. Fin = fin du dernier mot + 0,15 s, fondu de 60 ms. L'original est gardé en segNN.orig.wav.

Usage (Python système, faster-whisper) : python trim_tail.py <dossier>
"""
import io
import subprocess
import sys
from pathlib import Path

import numpy as np
from faster_whisper import WhisperModel

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8")
d = Path(sys.argv[1])
model = WhisperModel("medium", device="cuda", compute_type="float16", local_files_only=True)
for f in sorted(d.glob("seg??.wav")):
    orig = f.with_suffix(".orig.wav")
    if not orig.exists():
        f.replace(orig)
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(orig), "-f", "f32le", "-ac", "1", "-ar", "16000", "-"],
                         check=True, capture_output=True).stdout
    audio = np.frombuffer(raw, dtype=np.float32)
    segments, _ = model.transcribe(audio, language="fr", beam_size=5, condition_on_previous_text=False,
                                   temperature=0, word_timestamps=True)
    words = [w for s in segments for w in s.words]
    total = len(audio) / 16000
    end = min(total, words[-1].end + 0.15) if words else total
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(orig), "-af",
                    f"atrim=0:{end:.3f},afade=t=out:st={max(0, end - 0.06):.3f}:d=0.06", str(f)], check=True)
    print(f"{f.name}: {total:.2f} s → {end:.2f} s  « {' '.join(w.word.strip() for w in words)} »")
