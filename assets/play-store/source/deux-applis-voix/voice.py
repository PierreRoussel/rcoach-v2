"""Voix off féminine synthétique (Chatterbox multilingue, local, GPU) — aucune voix de personne réelle.

Adapté de `petit-dej-voix/clone.py`. Différence : --ref est facultatif.
  - sans --ref : voix intégrée du modèle (`conds.pt` de ResembleAI/chatterbox, licence MIT) ;
  - avec --ref : référence qui doit elle-même être synthétique (ex. une sortie de la voix intégrée,
    pour ré-ancrer le timbre sur du français). Ne jamais passer l'enregistrement d'une personne sans son accord.

Usage (venv Chatterbox) :
  python voice.py --out <dossier> [--script script.txt] [--ref synth.wav] [--takes 6]
      [--exaggeration 0.55] [--cfg 0.5] [--temperature 0.6] [--t3 v2]
script.txt : « début|texte » par ligne ; <sub alias='X'>Y</sub> devient X.
Sorties : segNN.wav (ou segNN_tK.wav avec --takes > 1) + takes.json.
"""
import argparse
import json
import logging
import re
import sys
from pathlib import Path

import torch
import soundfile as sf

from chatterbox.mtl_tts import ChatterboxMultilingualTTS


def plain(text: str) -> str:
    text = re.sub(r"<sub\s+alias=['\"]([^'\"]+)['\"]\s*>.*?</sub>", r"\1", text)
    text = re.sub(r"<[^>]+>", "", text)
    text = text.replace("…", ",").replace("...", ",")
    return re.sub(r"\s+", " ", text).strip()


class _EosWatch(logging.Handler):
    def __init__(self):
        super().__init__()
        self.hits = 0

    def emit(self, record):
        if "forcing EOS" in record.getMessage():
            self.hits += 1


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--ref", default="", help="référence SYNTHÉTIQUE (facultatif) ; vide = voix intégrée")
    p.add_argument("--out", required=True)
    p.add_argument("--script", default=str(Path(__file__).with_name("script.txt")))
    p.add_argument("--exaggeration", type=float, default=0.55)
    p.add_argument("--cfg", type=float, default=0.5)
    p.add_argument("--temperature", type=float, default=0.6)
    p.add_argument("--takes", type=int, default=1)
    p.add_argument("--seed", type=int, default=7)
    p.add_argument("--t3", default="v2", choices=["v2", "v3"])
    p.add_argument("--only", default="", help="indices de lignes à générer, ex. 0,3")
    a = p.parse_args()

    device = "cuda" if torch.cuda.is_available() else "cpu"
    print(f"appareil : {device}", flush=True)
    model = ChatterboxMultilingualTTS.from_pretrained(device=device)
    if a.t3 == "v3":
        from huggingface_hub import hf_hub_download
        from safetensors.torch import load_file
        state = load_file(hf_hub_download("ResembleAI/chatterbox", "t3_mtl23ls_v3.safetensors"))
        if "model" in state:
            state = state["model"][0]
        model.t3.load_state_dict(state)
        model.t3.to(device).eval()
    if a.ref:
        model.prepare_conditionals(a.ref, exaggeration=a.exaggeration)
        print(f"référence : {a.ref}", flush=True)
    else:
        assert model.conds is not None, "conds.pt (voix intégrée) introuvable"
        print("voix intégrée (conds.pt)", flush=True)

    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    watch = _EosWatch()
    logging.getLogger("chatterbox").addHandler(watch)
    only = {int(x) for x in a.only.split(",") if x.strip()}
    manifest = []
    lines = [l for l in Path(a.script).read_text(encoding="utf-8-sig").splitlines() if l.strip()]
    for i, line in enumerate(lines):
        if only and i not in only:
            continue
        text = plain(line.split("|", 1)[1])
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
