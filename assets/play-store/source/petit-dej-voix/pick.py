"""Choisit, pour chaque phrase, la prise dont la transcription (asr.json) colle le mieux au texte attendu.

Usage : python pick.py <dossier> [script.txt] [durée totale]
(lit takes.json et asr.json, écrit segNN.wav et picks.json ; avec script.txt, pénalise les prises
qui débordent sur la phrase suivante)
La reconnaissance Windows est approximative : on compare des prises entre elles, pas à une vérité absolue.
"""
import difflib
import io
import json
import re
import shutil
import sys
import unicodedata
from pathlib import Path

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8")

NUMS = {"vingt-cinq": "25", "trente": "30", "vingt-sept": "27", "vingt": "20", "huit": "8", "sept": "7", "six": "6",
        "cinq": "5", "neuf": "9", "quatre-vingts": "80", "quatre-vingt-cinq": "85", "deux": "2", "un": "1"}


def norm(t: str) -> str:
    t = t.lower()
    for k in sorted(NUMS, key=len, reverse=True):
        t = re.sub(rf"\b{k}\b", NUMS[k], t)
    t = unicodedata.normalize("NFKD", t)
    t = "".join(c for c in t if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", " ", t).strip()


d = Path(sys.argv[1])
takes = json.loads((d / "takes.json").read_text(encoding="utf-8"))
asr = json.loads((d / "asr.json").read_text(encoding="utf-8-sig"))
budget = {}
if len(sys.argv) > 2:
    starts = [float(l.split("|", 1)[0]) for l in Path(sys.argv[2]).read_text(encoding="utf-8-sig").splitlines() if l.strip()]
    total = float(sys.argv[3]) if len(sys.argv) > 3 else 32.0
    for i, s0 in enumerate(starts):
        budget[i] = (starts[i + 1] if i + 1 < len(starts) else total) - s0 - 0.15
best = {}
for t in takes:
    heard = norm(asr.get(t["file"], ""))
    want = norm(t["text"])
    score = difflib.SequenceMatcher(None, want, heard).ratio()
    # Débit plausible en français : ~13 à 17 caractères par seconde. Pénalise les prises trop longues (bafouillage).
    cps = t["chars"] / max(t["duration"], 0.1)
    if cps < 11:
        score -= (11 - cps) * 0.04
    # Durée parlée (silences de début et de fin retirés à 45 dB sous le maximum, comme au montage).
    import numpy as np, soundfile as sf
    y, sr = sf.read(str(d / t["file"]))
    loud = np.flatnonzero(np.abs(y) > np.abs(y).max() * 10 ** (-45 / 20))
    spoken = (loud[-1] - loud[0]) / sr if loud.size else t["duration"]
    t["spoken"] = round(float(spoken), 2)
    if t["line"] in budget and spoken > budget[t["line"]]:
        score -= (spoken - budget[t["line"]]) * 0.08
    # Question (texte finissant par « ? ») : on veut une voix qui MONTE sur la dernière syllabe.
    # Hauteur (pyin) sur les trames voisées, en écartant les erreurs d'octave et les bruits de fin
    # (trames à plus de 7 demi-tons de la médiane). Montée = médiane des 0,3 dernières secondes voisées
    # − médiane de la prise, en demi-tons (≥ +2 : intonation de question audible ; ≈ 0 ou moins : phrase plate).
    if t["text"].rstrip().endswith("?"):
        import librosa
        mono = y if y.ndim == 1 else y.mean(axis=1)
        hop = 256
        f0, voiced, _ = librosa.pyin(mono.astype("float32"), fmin=65, fmax=450, sr=sr, frame_length=1024, hop_length=hop)
        times = np.arange(f0.size) * hop / sr
        ok = voiced & ~np.isnan(f0)
        if ok.sum() >= 12:
            med = np.median(f0[ok])
            ok &= np.abs(12 * np.log2(np.where(ok, f0, med) / med)) <= 7
            last = times[ok].max()
            tail = f0[ok & (times >= last - 0.3)]
            rise = 12 * np.log2(np.median(tail) / np.median(f0[ok]))
            t["rise_st"] = round(float(rise), 1)
            score += float(np.clip(rise, -4, 6)) * 0.04
    # Dynamisme : variation de hauteur (écart-type en demi-tons sur les trames voisées). Une voix plate
    # tourne autour de 2 dt, une voix vivante au-delà de 4. Léger bonus pour départager des prises au texte correct.
    import librosa as _lr
    _mono = (y if y.ndim == 1 else y.mean(axis=1)).astype("float32")
    _f0, _v, _ = _lr.pyin(_mono, fmin=65, fmax=450, sr=sr, frame_length=1024, hop_length=256)
    _ok = _v & ~np.isnan(_f0)
    if _ok.sum() >= 12:
        _st = 12 * np.log2(_f0[_ok] / np.median(_f0[_ok]))
        _st = _st[np.abs(_st) <= 9]
        t["pitch_sd"] = round(float(_st.std()), 2)
        score += float(np.clip(_st.std() - 3.5, -1.5, 2.0)) * 0.03
    t["score"] = round(score, 3)
    t["heard"] = asr.get(t["file"], "")
    if t["line"] not in best or score > best[t["line"]]["score"]:
        best[t["line"]] = t
for line, t in sorted(best.items()):
    shutil.copyfile(d / t["file"], d / f"seg{line:02d}.wav")
    print(f"seg{line:02d} ← {t['file']}  score {t['score']:.2f}  {t['spoken']} s parlé  {('montée %+.1f dt  ' % t['rise_st']) if 'rise_st' in t else ''}{('±%.1f dt  ' % t['pitch_sd']) if 'pitch_sd' in t else ''}entendu : {t['heard']}")
(d / "takes_scored.json").write_text(json.dumps(takes, ensure_ascii=False, indent=1), encoding="utf-8")
(d / "picks.json").write_text(json.dumps([best[k] for k in sorted(best)], ensure_ascii=False, indent=1), encoding="utf-8")
