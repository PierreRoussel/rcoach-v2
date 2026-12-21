"""Voix off clonée : génère chaque phrase de script.txt avec la voix de référence (Chatterbox, local, GPU).

Usage (depuis le venv Chatterbox) :
  python clone.py --out <dossier> [--script script.txt] [--takes 6] [--ref ref.wav] [--ref-question ref.wav]

Références par défaut : la voix de l'utilisateur, rangée HORS du dépôt (jamais dans git, elle permet de cloner
sa voix) dans %RCOACH_VOIX% ou, à défaut, %USERPROFILE%\tools\voix : v2_ref-dynamique.wav (phrases
affirmatives) et v2_ref-question.wav (phrases finissant par « ? »).

script.txt : une ligne par phrase, « début|texte ». Les balises SSML sont retirées ;
<sub alias='X'>Y</sub> devient X (prononciation de « RCoach », « Ciqual »).
Sorties : seg00.wav, seg01.wav… (avec --takes N > 1 : seg00_t1.wav… pour choisir la meilleure prise).
"""
import argparse
import json
import logging
import os
import re
import sys
from pathlib import Path

import torch
import soundfile as sf

from chatterbox.mtl_tts import ChatterboxMultilingualTTS


def plain(text: str) -> str:
    text = re.sub(r"<sub\s+alias=['\"]([^'\"]+)['\"]\s*>.*?</sub>", r"\1", text)
    text = re.sub(r"<[^>]+>", "", text)
    # Les points de suspension font souvent dérailler la fin de phrase : une virgule suffit.
    text = text.replace("…", ",").replace("...", ",")
    return re.sub(r"\s+", " ", text).strip()


class _EosWatch(logging.Handler):
    """Compte les fins de phrase forcées par Chatterbox (souvent un mot coupé ou répété)."""
    def __init__(self):
        super().__init__()
        self.hits = 0

    def emit(self, record):
        if "forcing EOS" in record.getMessage():
            self.hits += 1


VOIX = Path(os.environ.get("RCOACH_VOIX") or Path.home() / "tools" / "voix")


def _default(name: str):
    f = VOIX / name
    return str(f) if f.exists() else None


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--ref", default=_default("v2_ref-dynamique.wav"),
                   help="enregistrement de référence (wav/m4a/mp3), 10 s à 1 min ; le ton vient des 6 premières secondes")
    p.add_argument("--ref-question", default=_default("v2_ref-question.wav"),
                   help="référence pour les phrases qui finissent par « ? » (passage où ta voix monte franchement)")
    p.add_argument("--out", required=True)
    p.add_argument("--script", default=str(Path(__file__).with_name("script.txt")))
    p.add_argument("--exaggeration", type=float, default=0.55, help="énergie / expressivité (0,25 à 1)")
    p.add_argument("--cfg", type=float, default=0.5, help="plus bas = débit plus rapide et naturel")
    p.add_argument("--temperature", type=float, default=0.6)
    p.add_argument("--takes", type=int, default=1)
    p.add_argument("--seed", type=int, default=7)
    p.add_argument("--t3", default="v2", choices=["v2", "v3"],
                   help="poids du modèle : v2 (retenu à l'écoute, réglage A) ou v3 (plus récent)")
    a = p.parse_args()
    if not a.ref:
        p.error(f"aucune référence : passe --ref, ou dépose v2_ref-dynamique.wav dans {VOIX}")

    device = "cuda" if torch.cuda.is_available() else "cpu"
    print(f"appareil : {device}", flush=True)
    model = ChatterboxMultilingualTTS.from_pretrained(device=device)
    if a.t3 == "v3":
        # Le paquet PyPI 0.1.7 ne charge que v2 ; v3 n'échange que les poids T3 (même s3gen, même tokenizer).
        from huggingface_hub import hf_hub_download
        from safetensors.torch import load_file
        state = load_file(hf_hub_download("ResembleAI/chatterbox", "t3_mtl23ls_v3.safetensors"))
        if "model" in state:
            state = state["model"][0]
        model.t3.load_state_dict(state)
        model.t3.to(device).eval()
    print(f"modèle T3 : {a.t3}", flush=True)
    # Le modèle copie le ton des 6 premières secondes de la référence : une référence « question »
    # dédiée donne une intonation montante plus nette aux phrases interrogatives.
    model.prepare_conditionals(a.ref, exaggeration=a.exaggeration)
    conds_main = model.conds
    conds_question = None
    if a.ref_question:
        model.prepare_conditionals(a.ref_question, exaggeration=a.exaggeration)
        conds_question = model.conds
        model.conds = conds_main

    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    watch = _EosWatch()
    logging.getLogger("chatterbox").addHandler(watch)
    manifest = []
    lines = [l for l in Path(a.script).read_text(encoding="utf-8").splitlines() if l.strip()]
    for i, line in enumerate(lines):
        text = plain(line.split("|", 1)[1])
        model.conds = conds_question if (conds_question and text.rstrip().endswith("?")) else conds_main
        for take in range(1, a.takes + 1):
            torch.manual_seed(a.seed + take)
            watch.hits = 0
            wav = model.generate(text, language_id="fr", exaggeration=a.exaggeration,
                                 cfg_weight=a.cfg, temperature=a.temperature)
            name = f"seg{i:02d}.wav" if a.takes == 1 else f"seg{i:02d}_t{take}.wav"
            sf.write(str(out / name), wav.squeeze(0).numpy(), model.sr)
            dur = wav.shape[-1] / model.sr
            manifest.append({"line": i, "take": take, "file": name, "duration": round(dur, 2),
                             "chars": len(text), "eos_forced": watch.hits > 0, "text": text})
            print(f"{name}  {dur:5.2f} s  {'EOS forcé  ' if watch.hits else ''}{text}", flush=True)
    (out / "takes.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    sys.exit(main())
