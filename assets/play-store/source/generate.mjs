/**
 * Génère le kit Play Store RCoach (thème Obsidienne / Crème).
 * Usage :
 *   node assets/play-store/source/generate.mjs           # kit Play (sombre) + captures site
 *   node assets/play-store/source/generate.mjs --light   # captures site en Crème (clair)
 *
 * Les captures du site vitrine sont copiées dans `public/marketing/phone-*.png`
 * (sombre) et `public/marketing/phone-*-light.png` (clair), avec leur version
 * WebP 540 px servie par le site (ffmpeg requis).
 */
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  PALETTES,
  loadHumanBodySvg,
  promoFriendsHtml,
  promoOverloadHtml,
  promoStatsBodyHtml,
} from './promo.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '../../..')
const OUT = path.resolve(__dirname, '..')
const MODE = process.argv.includes('--light') ? 'light' : 'dark'
const RAW = path.join(OUT, MODE === 'light' ? '_raw-light' : '_raw')
const SHOTS = path.join(OUT, MODE === 'light' ? 'screenshots-light' : 'screenshots')
const MARKETING = path.join(ROOT, 'public/marketing')
const MAQUETTES = path.join(ROOT, 'design-handoff/maquettes')
const BRAND_ICON = path.join(ROOT, 'assets/brand/icon')

const COLORS = {
  bg: '#1E232C',
  surface: '#272D38',
  surface2: '#313846',
  text: '#F3EFE8',
  text2: '#CCC8BF',
  accent: '#D8B26E',
  cream: '#F2ECDF',
  creamMark: '#F3EFE8',
  ink: '#1A1B1F',
}

/** Couleurs du cadre téléphone (fond, titre, bezel) selon le mode. */
const FRAME_COLORS = {
  dark: {
    bg: COLORS.bg,
    text: COLORS.text,
    accent: COLORS.accent,
    bezel: COLORS.surface,
  },
  light: {
    bg: PALETTES.light.bg,
    text: PALETTES.light.text,
    accent: PALETTES.light.accent,
    bezel: PALETTES.light.surface2,
  },
}

/** Captures Play réutilisées sur le site vitrine (`MARKETING_PHONE_SHOTS`). */
const MARKETING_SHOTS = {
  '01-home': 'phone-home',
  '02-stats': 'phone-stats',
  '03-overload': 'phone-overload',
  '05-diet': 'phone-diet',
}

/** Monogramme officiel (C jauge + R) — même géométrie que `assets/brand/icon/`. */
function brandMarkLayers({ track, gauge, r, trackAlpha = 0.22 }) {
  const s = (d, color, w, opacity = 1) =>
    `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${
      opacity < 1 ? ` stroke-opacity="${opacity}"` : ''
    }/>`
  return [
    s('M68.14,39.86 A20,20 0 1,0 68.14,68.14', track, 5.5, trackAlpha),
    s('M68.14,39.86 A20,20 0 1,0 44,71.32', gauge, 5.5),
    s('M45.7,45.1 H56.45 A5,5 0 0,1 56.45,55.1 H51.7', r, 3),
    s('M58,55.2 L62.4,62.9', r, 3),
  ].join('\n  ')
}

/** @type {{ id: string, eyebrow: string, title: string, maquette?: string, promo?: 'stats'|'overload'|'friends' }[]} */
const SCREENS = [
  {
    id: '01-home',
    maquette: 'HomeSombre.dc.html',
    eyebrow: 'ACCUEIL',
    title: 'Séance du jour,\nprête à démarrer',
  },
  {
    id: '02-stats',
    promo: 'stats',
    eyebrow: 'STATS AVANCÉES',
    title: 'Carte musculaire\net volume détaillé',
  },
  {
    id: '03-overload',
    promo: 'overload',
    eyebrow: 'SURCHARGE',
    title: 'Progression auto\nsuggérée à chaque série',
  },
  {
    id: '04-friends',
    promo: 'friends',
    eyebrow: 'AMIS',
    title: 'Encouragez votre\ncercle en un tap',
  },
  {
    id: '05-diet',
    maquette: 'DieteSombre.dc.html',
    eyebrow: 'DIÈTE',
    title: 'Macros et calories\nau quotidien',
  },
]

async function ensureDirs() {
  await mkdir(RAW, { recursive: true })
  await mkdir(SHOTS, { recursive: true })
}

async function captureMaquette(page, file, outPath) {
  const url = pathToFileURL(path.join(MAQUETTES, file)).href
  await page.goto(url, { waitUntil: 'networkidle' })
  // Nettoie placeholders DC non évalués (texte + attributs)
  await page.evaluate(() => {
    const samples = ['E', '60', '80', '10', '8', '7', '—']
    let i = 0
    const next = () => samples[i++ % samples.length]
    const scrub = (s) => (s.includes('{{') ? s.replace(/\{\{[^}]+\}\}/g, next) : s)
    document.querySelectorAll('*').forEach((el) => {
      for (const attr of [...el.attributes]) {
        if (attr.value.includes('{{')) el.setAttribute(attr.name, scrub(attr.value))
      }
    })
    const walk = (node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const t = node.textContent ?? ''
        if (t.includes('{{')) node.textContent = scrub(t)
        return
      }
      for (const child of [...node.childNodes]) walk(child)
    }
    walk(document.body)
    document.querySelectorAll('input').forEach((input) => {
      if ((input.value || '').includes('{{')) input.value = next()
    })
  })
  const theme = page.locator('.theme').first()
  await theme.waitFor({ state: 'visible', timeout: 15000 })
  const box = await theme.boundingBox()
  if (!box) throw new Error(`No bounding box for ${file}`)
  await page.screenshot({
    path: outPath,
    clip: {
      x: Math.max(0, box.x),
      y: Math.max(0, box.y),
      width: Math.ceil(box.width),
      height: Math.ceil(box.height),
    },
  })
}

function phoneFrameHtml({ shotDataUrl, eyebrow, title, frame = FRAME_COLORS.dark }) {
  const titleHtml = title
    .split('\n')
    .map((line) => `<div>${escapeHtml(line)}</div>`)
    .join('')
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8"/>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@600;700&display=swap"/>
<style>
  * { box-sizing: border-box; margin: 0; }
  body {
    width: 1080px; height: 1920px;
    background: ${frame.bg};
    color: ${frame.text};
    font-family: 'Hanken Grotesk', system-ui, sans-serif;
    font-variant-numeric: tabular-nums;
    overflow: hidden;
  }
  .wrap {
    height: 100%;
    padding: 72px 64px 56px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 40px;
  }
  .copy { width: 100%; text-align: center; }
  .eyebrow {
    font-size: 22px; font-weight: 600; letter-spacing: 0.14em;
    color: ${frame.accent}; margin-bottom: 16px;
  }
  .title {
    font-size: 56px; font-weight: 700; line-height: 1.12;
    letter-spacing: -0.02em;
  }
  .phone {
    width: 780px;
    flex: 1;
    display: flex;
    align-items: flex-end;
    justify-content: center;
    min-height: 0;
  }
  .bezel {
    width: 720px;
    height: 1480px;
    background: ${frame.bezel};
    border-radius: 56px;
    padding: 18px;
    display: flex;
  }
  .screen {
    flex: 1;
    border-radius: 40px;
    overflow: hidden;
    background: ${frame.bg};
  }
  .screen img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top center;
    display: block;
  }
</style>
</head>
<body>
  <div class="wrap">
    <div class="copy">
      <div class="eyebrow">${escapeHtml(eyebrow)}</div>
      <div class="title">${titleHtml}</div>
    </div>
    <div class="phone">
      <div class="bezel">
        <div class="screen"><img src="${shotDataUrl}" alt=""/></div>
      </div>
    </div>
  </div>
</body>
</html>`
}

function featureGraphicHtml(bodySvg) {
  const mark = brandMarkLayers({
    track: COLORS.creamMark,
    gauge: COLORS.accent,
    r: COLORS.creamMark,
  })
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8"/>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@600;700&display=swap"/>
<style>
  * { box-sizing: border-box; margin: 0; }
  body {
    width: 1024px; height: 500px;
    background: ${COLORS.bg};
    color: ${COLORS.text};
    font-family: 'Hanken Grotesk', system-ui, sans-serif;
    overflow: hidden;
  }
  .row {
    height: 100%;
    display: grid;
    grid-template-columns: 1fr 1fr;
    align-items: center;
    padding: 40px 48px;
    gap: 28px;
  }
  .brand {
    display: flex; align-items: center; gap: 14px; margin-bottom: 22px;
  }
  .wordmark {
    font-size: 40px; font-weight: 700; letter-spacing: -0.03em; line-height: 1;
  }
  .eyebrow {
    font-size: 15px; font-weight: 600; letter-spacing: 0.14em;
    color: ${COLORS.accent}; margin-bottom: 12px;
  }
  .headline {
    font-size: 40px; font-weight: 700; line-height: 1.12;
    letter-spacing: -0.02em; margin-bottom: 14px;
  }
  .sub {
    font-size: 18px; font-weight: 600; color: ${COLORS.text2}; line-height: 1.4;
    max-width: 440px; margin-bottom: 22px;
  }
  .bullets { display: flex; flex-direction: column; gap: 10px; }
  .bullet {
    display: flex; align-items: center; gap: 12px;
    background: ${COLORS.surface}; border-radius: 16px; padding: 12px 16px;
  }
  .bullet .tag {
    font-size: 11px; font-weight: 600; letter-spacing: 0.1em;
    color: ${COLORS.accent}; min-width: 92px;
  }
  .bullet .txt { font-size: 15px; font-weight: 600; }
  .panel {
    height: 420px;
    background: ${COLORS.surface};
    border-radius: 28px;
    padding: 18px 18px 16px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .panel .label {
    font-size: 12px; font-weight: 600; letter-spacing: 0.12em;
    color: ${COLORS.accent};
  }
  .figure {
    flex: 1; min-height: 0; overflow: hidden;
    display: flex; align-items: center; justify-content: center;
  }
  .figure .human-body-svg { width: 100%; height: 100%; }
  .figure .human-body-svg #body-back > path,
  .figure .human-body-svg #body-front > path { fill: #3a4250; }
  .caption { font-size: 14px; color: ${COLORS.text2}; font-weight: 600; text-align: center; }
</style>
</head>
<body>
  <div class="row">
    <div>
      <div class="brand">
        <svg width="60" height="60" viewBox="0 0 108 108" aria-hidden="true">${mark}</svg>
        <div class="wordmark">rcoach</div>
      </div>
      <div class="eyebrow">SPORT &amp; NUTRITION</div>
      <div class="headline">Stats, surcharge<br/>et amis inclus</div>
      <div class="sub">Carte musculaire, suggestions de charge auto et encouragements — pour progresser ensemble.</div>
      <div class="bullets">
        <div class="bullet"><span class="tag">STATS</span><span class="txt">Carte musculaire face + dos</span></div>
        <div class="bullet"><span class="tag">SURCHARGE</span><span class="txt">+2,5 kg suggérés automatiquement</span></div>
        <div class="bullet"><span class="tag">AMIS</span><span class="txt">Encouragez en un tap 🔥</span></div>
      </div>
    </div>
    <div class="panel">
      <div class="label">STATS AVANCÉES</div>
      <div class="figure" id="figure">${bodySvg}</div>
      <div class="caption">Volume · PR · intensité par zone</div>
    </div>
  </div>
<script>
(() => {
  const intensities = {chest:0.92,shoulders:0.78,biceps:0.55,triceps:0.48,back:0.88,abs:0.35,legs:0.62,glutes:0.7,forearms:0.28,calves:0.4};
  const map = {"chest":"chest","abdominals":"abs","obliques":"abs","shoulders":"shoulders","traps":"shoulders","biceps":"biceps","triceps":"triceps","upper-back":"back","lats":"back","middle-back":"back","glutes":"glutes","quadriceps":"legs","hamstrings":"legs","forearms":"forearms","calves":"calves"};
  const mix = (a) => {
    const m = 0.14 + Math.min(1, Math.max(0, a)) * 0.76;
    return 'rgb('+Math.round(0xd8*m+0x31*(1-m))+','+Math.round(0xb2*m+0x38*(1-m))+','+Math.round(0x6e*m+0x46*(1-m))+')';
  };
  document.querySelectorAll('.muscle').forEach((group) => {
    const key = map[group.id];
    const intensity = key ? (intensities[key] || 0) : 0;
    if (intensity <= 0) return;
    const fill = mix(intensity);
    group.querySelectorAll('path').forEach((path) => {
      path.style.fill = fill;
      path.style.fillOpacity = '0.85';
    });
  });
})();
</script>
</body>
</html>`
}

function iconHtmlCream() {
  const mark = brandMarkLayers({
    track: COLORS.ink,
    gauge: COLORS.ink,
    r: COLORS.ink,
    trackAlpha: 0.22,
  })
  return `<!doctype html>
<html><head><meta charset="utf-8"/><style>
  *{margin:0} body{width:512px;height:512px;background:${COLORS.cream};overflow:hidden}
  .c{width:512px;height:512px;display:flex;align-items:center;justify-content:center}
</style></head>
<body><div class="c">
<svg width="340" height="340" viewBox="0 0 108 108">${mark}</svg>
</div></body></html>`
}

function escapeHtml(s) {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

async function renderHtml(page, html, outPath, size) {
  await page.setViewportSize(size)
  await page.setContent(html, { waitUntil: 'networkidle' })
  await page.screenshot({ path: outPath, type: 'png' })
}

async function main() {
  await ensureDirs()
  const browser = await chromium.launch()
  // dpr 2 pour les raw (netteté dans les cadres) ; dpr 1 pour tailles Play exactes
  const pageHi = await browser.newPage({ deviceScaleFactor: 2 })
  const pageExact = await browser.newPage({ deviceScaleFactor: 1 })

  const bodySvg = await loadHumanBodySvg(ROOT)
  const palette = PALETTES[MODE]

  // 1) Raw captures (maquettes + écrans promo)
  await pageHi.setViewportSize({ width: 450, height: 900 })
  for (const screen of SCREENS) {
    const rawPath = path.join(RAW, `${screen.id}.png`)
    if (screen.maquette) {
      const maquette =
        MODE === 'light' ? screen.maquette.replace('Sombre', 'Lumiere') : screen.maquette
      console.log('maquette', maquette)
      await captureMaquette(pageHi, maquette, rawPath)
      continue
    }
    console.log('promo', screen.promo)
    const promoHtml =
      screen.promo === 'stats'
        ? promoStatsBodyHtml(bodySvg, palette)
        : screen.promo === 'overload'
          ? promoOverloadHtml(palette)
          : promoFriendsHtml(palette)
    await pageHi.setViewportSize({ width: 390, height: 844 })
    await pageHi.setContent(promoHtml, { waitUntil: 'networkidle' })
    await pageHi.screenshot({ path: rawPath, type: 'png' })
    await pageHi.setViewportSize({ width: 450, height: 900 })
  }

  // 2) Framed phone screenshots @1080x1920 (exigence Play : 320–3840, ici exact)
  for (const screen of SCREENS) {
    const rawPath = path.join(RAW, `${screen.id}.png`)
    const buf = await import('node:fs/promises').then((fs) => fs.readFile(rawPath))
    const dataUrl = `data:image/png;base64,${buf.toString('base64')}`
    const html = phoneFrameHtml({
      shotDataUrl: dataUrl,
      eyebrow: screen.eyebrow,
      title: screen.title,
      frame: FRAME_COLORS[MODE],
    })
    const out = path.join(SHOTS, `${screen.id}.png`)
    console.log('frame', screen.id)
    await renderHtml(pageExact, html, out, { width: 1080, height: 1920 })
    const marketingName = MARKETING_SHOTS[screen.id]
    if (marketingName) {
      const suffix = MODE === 'light' ? '-light' : ''
      const marketingPng = path.join(MARKETING, `${marketingName}${suffix}.png`)
      await copyFile(out, marketingPng)
      // Version servie par le site : affichée ~260 px de large, 540 px suffit en 2x.
      execFileSync('ffmpeg', [
        '-y', '-loglevel', 'error', '-i', marketingPng,
        '-vf', 'scale=540:-1:flags=lanczos', '-c:v', 'libwebp', '-quality', '82',
        marketingPng.replace(/\.png$/, '.webp'),
      ])
    }
  }

  if (MODE === 'light') {
    // Kit Play = sombre uniquement ; le mode clair ne sert qu'au site vitrine.
    await pageHi.close()
    await pageExact.close()
    await browser.close()
    console.log('done (light) →', SHOTS, '+', MARKETING)
    return
  }

  // 3) Feature graphic 1024x500 (taille imposée) — carte musculaire à droite
  console.log('feature-graphic')
  await renderHtml(pageExact, featureGraphicHtml(bodySvg), path.join(OUT, 'feature-graphic.png'), {
    width: 1024,
    height: 500,
  })

  // 4) Icons 512 — source de vérité brand
  console.log('icon-512')
  await copyFile(path.join(BRAND_ICON, 'play-store-512.png'), path.join(OUT, 'icon-512.png'))
  await renderHtml(pageExact, iconHtmlCream(), path.join(OUT, 'icon-512-cream.png'), {
    width: 512,
    height: 512,
  })

  await pageHi.close()
  await pageExact.close()

  await browser.close()

  // sanity : brand icon existe
  await readFile(path.join(BRAND_ICON, 'play-store-512.png'))

  const readme = `# Kit Play Store — RCoach (Obsidienne / Crème)

Généré le ${new Date().toISOString().slice(0, 10)} depuis les maquettes \`design-handoff/maquettes/*Sombre\` + logo \`assets/brand/icon/\`.

## Contenu

| Fichier | Format Play | Usage |
|---------|-------------|--------|
| \`feature-graphic.png\` | **1024 × 500** | Image mise en avant |
| \`icon-512.png\` | **512 × 512** | Icône Play (= \`assets/brand/icon/play-store-512.png\`) |
| \`icon-512-cream.png\` | 512 × 512 | Variante crème (option) |
| \`screenshots/01-home.png\` | **1080 × 1920** | Accueil |
| \`screenshots/02-stats.png\` | **1080 × 1920** | Stats avancées (carte musculaire) |
| \`screenshots/03-overload.png\` | **1080 × 1920** | Surcharge progressive auto |
| \`screenshots/04-friends.png\` | **1080 × 1920** | Encouragements amis |
| \`screenshots/05-diet.png\` | **1080 × 1920** | Diète / macros |

## Textes suggérés (FR)

- **Titre** (≤ 30) : \`RCoach — sport & nutrition\`
- **Description courte** (≤ 80) : \`Stats musculaires, surcharge auto et encouragements amis.\`
- Ordre Play conseillé : Stats → Surcharge → Amis → Accueil → Diète.

## Régénérer

\`\`\`bash
node assets/brand/icon/generate.mjs   # si le logo a changé
node assets/play-store/source/generate.mjs
\`\`\`

Prérequis : \`design-handoff/\` présent en local (gitignored), Playwright installé.

## Notes marque

- Thème : aplats Obsidienne (\`#1E232C\`) + accent champagne (\`#D8B26E\`), police Hanken Grotesk.
- Marque : monogramme **C jauge + R** (\`assets/brand/icon/\`).
- Pas de dégradé / glow / ombre (aligné design system).
`
  await writeFile(path.join(OUT, 'README.md'), readme, 'utf8')
  console.log('done →', OUT)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
