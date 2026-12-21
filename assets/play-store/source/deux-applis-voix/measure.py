"""Mesures objectives d'un fichier voix : durée, hauteur (F0 médiane, pyin), niveaux (crête, RMS, LUFS approx.).

Usage : python measure.py a.wav [b.wav …]
Repères F0 : voix d'homme adulte ≈ 85–155 Hz, voix de femme adulte ≈ 165–255 Hz.
"""
import io
import sys

import librosa
import numpy as np

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8")

for path in sys.argv[1:]:
    y, sr = librosa.load(path, sr=None, mono=True)
    dur = len(y) / sr
    f0, voiced, _ = librosa.pyin(y, fmin=60, fmax=400, sr=sr, frame_length=2048)
    f0 = f0[voiced & ~np.isnan(f0)]
    peak = 20 * np.log10(np.abs(y).max() + 1e-9)
    rms = 20 * np.log10(np.sqrt(np.mean(y**2)) + 1e-9)
    print(f"{path}\n  durée {dur:.2f} s · F0 médiane {np.median(f0):.0f} Hz (p10 {np.percentile(f0, 10):.0f}, p90 {np.percentile(f0, 90):.0f})"
          f" · crête {peak:.1f} dBFS · RMS {rms:.1f} dBFS")
