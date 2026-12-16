"""P1-07 — génère les photos synthétiques du corpus d'éval de l'import IA.

Images fabriquées (aucune donnée personnelle) : carnet manuscrit incliné,
tableau blanc, capture d'écran d'un tableur. Usage :
  python3 scripts/generate-session-import-eval-images.py
Sortie : src/lib/session-import/eval/images/*.jpg (déterministe, graine fixe).
"""
import os
import random

from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'lib', 'session-import', 'eval', 'images')
FONTS = ['/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/truetype/freefont/FreeSans.ttf']


def font(size, oblique=False):
    candidates = ['/usr/share/fonts/truetype/freefont/FreeSansOblique.ttf'] if oblique else []
    for path in candidates + FONTS:
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def noisy(img, rng, amount=10):
    px = img.load()
    w, h = img.size
    for _ in range(w * h // 40):
        x, y = rng.randrange(w), rng.randrange(h)
        r, g, b = px[x, y]
        d = rng.randint(-amount, amount)
        px[x, y] = (max(0, min(255, r + d)), max(0, min(255, g + d)), max(0, min(255, b + d)))
    return img


def notebook(rng):
    img = Image.new('RGB', (900, 1200), (246, 241, 222))
    d = ImageDraw.Draw(img)
    for y in range(120, 1200, 48):
        d.line([(0, y), (900, y)], fill=(170, 190, 220), width=2)
    d.line([(90, 0), (90, 1200)], fill=(220, 120, 120), width=2)
    lines = ['Lundi - Jambes', 'Squat 4x6 110kg', 'Presse 3x12 200kg', 'Leg curl 3x10 45kg', 'Mollets 4x15']
    f = font(40, oblique=True)
    y = 128
    for line in lines:
        d.text((110 + rng.randint(-6, 6), y - 40), line, font=f, fill=(30, 40, 110))
        y += 96
    img = img.rotate(-4, expand=True, fillcolor=(90, 80, 70))
    return noisy(img.filter(ImageFilter.GaussianBlur(0.8)), rng)


def whiteboard(rng):
    img = Image.new('RGB', (1280, 800), (235, 236, 232))
    d = ImageDraw.Draw(img)
    f = font(52)
    lines = ['WOD', 'Tractions 5x5', 'Pompes 5x20', 'Gainage 3x60s']
    for i, line in enumerate(lines):
        d.text((120 + rng.randint(-10, 10), 90 + i * 150), line, font=f, fill=(20, 60, 160) if i else (180, 30, 30))
    img = img.transform(img.size, Image.Transform.PERSPECTIVE, (1, 0.05, -20, 0.02, 1, -10, 0.00004, 0.00002), fillcolor=(60, 60, 60))
    return noisy(img.filter(ImageFilter.GaussianBlur(1.1)), rng, 14)


def spreadsheet(rng):
    img = Image.new('RGB', (1080, 700), (255, 255, 255))
    d = ImageDraw.Draw(img)
    f = font(30)
    rows = [['Exercice', 'Séries', 'Reps', 'Charge'], ['Développé militaire', '4', '8', '40'], ['Élévations latérales', '3', '15', '8'], ['Face pull', '3', '15', '25']]
    cols = [40, 520, 700, 860]
    for r, row in enumerate(rows):
        y = 60 + r * 80
        if r == 0:
            d.rectangle([20, y - 10, 1060, y + 60], fill=(225, 235, 250))
        for c, cell in enumerate(row):
            d.text((cols[c], y + 6), cell, font=f, fill=(20, 20, 20))
        d.line([(20, y + 60), (1060, y + 60)], fill=(200, 200, 200), width=2)
    return img


def main():
    os.makedirs(OUT, exist_ok=True)
    rng = random.Random(47)
    for name, build in [('notebook-legs', notebook), ('whiteboard-wod', whiteboard), ('spreadsheet-shoulders', spreadsheet)]:
        build(rng).convert('RGB').save(os.path.join(OUT, f'{name}.jpg'), 'JPEG', quality=72)


if __name__ == '__main__':
    main()
