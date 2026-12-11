# Kit Play Store — RCoach (Obsidienne / Crème)

Généré le 2026-12-11 depuis les maquettes `design-handoff/maquettes/*Sombre` + logo `assets/brand/icon/`.

## Contenu

| Fichier | Format Play | Usage |
|---------|-------------|--------|
| `feature-graphic.png` | **1024 × 500** | Image mise en avant |
| `icon-512.png` | **512 × 512** | Icône Play (= `assets/brand/icon/play-store-512.png`) |
| `icon-512-cream.png` | 512 × 512 | Variante crème (option) |
| `screenshots/01-home.png` | **1080 × 1920** | Accueil |
| `screenshots/02-stats.png` | **1080 × 1920** | Stats avancées (carte musculaire) |
| `screenshots/03-overload.png` | **1080 × 1920** | Surcharge progressive auto |
| `screenshots/04-friends.png` | **1080 × 1920** | Encouragements amis |
| `screenshots/05-diet.png` | **1080 × 1920** | Diète / macros |

## Textes suggérés (FR)

- **Titre** (≤ 30) : `RCoach — sport & nutrition`
- **Description courte** (≤ 80) : `Stats musculaires, surcharge auto et encouragements amis.`
- Ordre Play conseillé : Stats → Surcharge → Amis → Accueil → Diète.

## Régénérer

```bash
node assets/brand/icon/generate.mjs   # si le logo a changé
node assets/play-store/source/generate.mjs
```

Prérequis : `design-handoff/` présent en local (gitignored), Playwright installé.

## Notes marque

- Thème : aplats Obsidienne (`#1E232C`) + accent champagne (`#D8B26E`), police Hanken Grotesk.
- Marque : monogramme **C jauge + R** (`assets/brand/icon/`).
- Pas de dégradé / glow / ombre (aligné design system).
