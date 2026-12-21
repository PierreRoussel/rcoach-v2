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
    t["score"] = round(score, 3)
    t["heard"] = asr.get(t["file"], "")
    if t["line"] not in best or score > best[t["line"]]["score"]:
        best[t["line"]] = t
for line, t in sorted(best.items()):
    shutil.copyfile(d / t["file"], d / f"seg{line:02d}.wav")
    print(f"seg{line:02d} ← {t['file']}  score {t['score']:.2f}  {t['spoken']} s parlé  entendu : {t['heard']}")
(d / "picks.json").write_text(json.dumps([best[k] for k in sorted(best)], ensure_ascii=False, indent=1), encoding="utf-8")
