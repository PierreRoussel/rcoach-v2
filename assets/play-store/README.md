# Kit Play Store — RCoach (Obsidienne / Crème)

Généré le 2026-12-15 depuis les maquettes `design-handoff/maquettes/*Sombre` + logo `assets/brand/icon/`.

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

## Captures de la fiche Play (8 visuels)

`screenshots-store/01…08-*.png` — **1080 × 1920**, titre-bénéfice + téléphone, fonds alternés Champagne / Obsidienne / Crème.
À téléverser dans cet ordre. Régénérer : `node assets/play-store/source/store-shots.mjs`.

Les dossiers `screenshots/` et `screenshots-light/` restent la source des visuels du site vitrine (`public/marketing/`).

## Vidéo promo (22 s, 60 i/s, avec musique)

- `video/rcoach-promo-1920x1080.mp4` — paysage, pour YouTube puis le champ « Vidéo » de la fiche Play.
- `video/rcoach-shorts-1080x1920.mp4` — vertical, pour Shorts / Reels / TikTok.
- `video/rcoach-promo-music.wav` — la musique seule (synthétisée par `source/promo-music.mjs`, aucun droit tiers).

Régénérer : `node assets/play-store/source/promo-video.mjs` (Playwright + `ffmpeg` dans le PATH).
Montage calé sur 120 BPM : une coupe toutes les 2 mesures (objet `T` du script).

## Textes de la fiche (FR)

Titre, description courte, description complète et plan de captures : [`listing-fr.md`](listing-fr.md).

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
