/**
 * Captures de la fiche Play Store — 8 visuels 1080 × 1920 avec titre-bénéfice.
 * Usage : node assets/play-store/source/store-shots.mjs
 * Sortie : assets/play-store/screenshots-store/
 *
 * Distinct de `generate.mjs`, dont les captures alimentent aussi le site vitrine
 * (`public/marketing/phone-*.png`) et les snapshots e2e.
 * Données de démonstration ; aplats Obsidienne / Champagne / Crème, sans dégradé ni ombre.
 */
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  loadHumanBodySvg,
  promoFriendsHtml,
  promoOverloadHtml,
  promoStatsBodyHtml,
} from './promo.mjs'
import {
  ARC_SVG,
  BACKDROPS,
  C,
  FONT,
  ROOT,
  dataUrl,
  dietScreenHtml,
  shootHtml,
  shootMaquette,
  titleHtml,
  workoutScreenHtml,
} from './store-screens.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const OUT = path.resolve(__dirname, '../screenshots-store')

/* ---------- Cadre 1080 × 1920 ---------- */

function phoneHtml(shot, bezel, style = '') {
  return `<div class="bezel" style="background:${bezel};${style}"><div class="screen"><img src="${dataUrl(shot)}" alt=""/></div></div>`
}

function frameCss(b) {
  return `
  *{box-sizing:border-box;margin:0}
  body{width:1080px;height:1920px;overflow:hidden;position:relative;background:${b.bg};color:${b.text};
    font-family:'Hanken Grotesk',system-ui,sans-serif;font-variant-numeric:tabular-nums}
  .arc{position:absolute;left:50%;top:1180px;width:1560px;height:1560px;margin-left:-780px;margin-top:-780px;opacity:.13}
  .copy{position:absolute;left:0;right:0;top:92px;padding:0 56px;text-align:center}
  .tag{display:inline-block;padding:13px 28px;border-radius:999px;background:${b.tagBg};color:${b.tagFg};
    font-size:26px;font-weight:700;letter-spacing:.14em}
  .title{margin-top:34px;font-size:96px;font-weight:800;line-height:1.03;letter-spacing:-.035em}
  .title em{font-style:normal;color:${b.hi}}
  .bezel{position:absolute;width:836px;height:1773px;border-radius:84px;padding:20px}
  .screen{width:100%;height:100%;border-radius:66px;overflow:hidden;background:${C.bg}}
  .screen img{width:100%;height:100%;object-fit:cover;object-position:top center;display:block}
  .chip{position:absolute;padding:26px 36px;border-radius:36px;background:${b.chipBg};color:${b.chipFg};
    border:6px solid ${b.bg};text-align:left}
  .chip b{display:block;font-size:66px;font-weight:800;letter-spacing:-.03em;line-height:1}
  .chip span{display:block;margin-top:8px;font-size:27px;font-weight:700;opacity:.82}
  `
}

function frameHtml({ shot, tag, title, backdrop, tilt = 0, chip }) {
  const b = BACKDROPS[backdrop]
  const chipHtml = chip
    ? `<div class="chip" style="top:${chip.top}px;${chip.side}:28px;transform:rotate(${chip.rotate ?? -tilt}deg)"><b>${chip.value}</b><span>${chip.label}</span></div>`
    : ''
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"/>${FONT}<style>${frameCss(b)}</style></head><body>
    ${ARC_SVG(b.arc)}
    <div class="copy"><span class="tag">${tag}</span><div class="title">${titleHtml(title)}</div></div>
    ${phoneHtml(shot, b.bezel, `left:122px;top:520px;transform:rotate(${tilt}deg);transform-origin:50% 30%`)}
    ${chipHtml}
  </body></html>`
}

/** Visuel de clôture : deux téléphones et les arguments clés. */
function closingHtml({ left, right }) {
  const b = BACKDROPS.dark
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"/>${FONT}<style>${frameCss(b)}
    .bezel{width:600px;height:1272px;border-radius:62px;padding:15px}
    .screen{border-radius:48px}
    .points{position:absolute;left:0;right:0;top:468px;display:flex;justify-content:center;gap:18px}
    .point{padding:16px 28px;border-radius:999px;background:${C.surface};font-size:30px;font-weight:700}
    .point i{font-style:normal;color:${C.accent};margin-right:10px}
  </style></head><body>
    ${ARC_SVG(b.arc)}
    <div class="copy"><span class="tag">RCOACH</span><div class="title">${titleHtml('Musculation + nutrition,\n*une seule app*')}</div></div>
    <div class="points">
      <div class="point"><i>✓</i>Gratuit pour démarrer</div>
      <div class="point"><i>✓</i>En français</div>
      <div class="point"><i>✓</i>Wear OS</div>
    </div>
    ${phoneHtml(left, b.bezel, 'left:14px;top:740px;transform:rotate(-5deg)')}
    ${phoneHtml(right, b.bezel, 'left:462px;top:640px;transform:rotate(5deg)')}
  </body></html>`
}

/* ---------- Main ---------- */

async function main() {
  await mkdir(OUT, { recursive: true })
  const browser = await chromium.launch()
  const raw = await browser.newPage({ deviceScaleFactor: 3 })
  const exact = await browser.newPage({ deviceScaleFactor: 1, viewport: { width: 1080, height: 1920 } })
  const bodySvg = await loadHumanBodySvg(ROOT)

  const shots = {
    overload: await shootHtml(raw, promoOverloadHtml(C)),
    workout: await shootHtml(raw, workoutScreenHtml()),
    diet: await shootHtml(raw, dietScreenHtml()),
    stats: await shootHtml(raw, promoStatsBodyHtml(bodySvg, C)),
    friends: await shootHtml(raw, promoFriendsHtml(C)),
    streak: await shootMaquette(raw, 'Serie7Sombre.dc.html'),
    home: await shootMaquette(raw, 'HomeSombre.dc.html', {
      'Bonjour, Support': 'Bonjour, Léa',
      'Aucun repas ajouté': '3 repas ajoutés',
      '2 633': '786',
      'Objectif 786': 'Objectif 2 633',
      '=S': 'L',
    }),
  }

  const frames = [
    { id: '01-surcharge', shot: shots.overload, backdrop: 'gold', tilt: -3, tag: 'SURCHARGE PROGRESSIVE',
      title: 'Sachez quand\n*monter vos charges*', chip: { value: '+2,5 kg', label: 'suggérés automatiquement', top: 1330, side: 'right' } },
    { id: '02-seance', shot: shots.workout, backdrop: 'dark', tilt: 3, tag: 'CARNET DE MUSCULATION',
      title: 'Chaque série notée\n*en 2 secondes*', chip: { value: '1:23', label: 'repos chronométré', top: 1716, side: 'right' } },
    { id: '03-nutrition', shot: shots.diet, backdrop: 'cream', tilt: -3, tag: 'CALORIES & MACROS',
      title: 'Vos calories,\n*sans prise de tête*', chip: { value: '148 g', label: 'de protéines aujourd’hui', top: 1700, side: 'left' } },
    { id: '04-stats', shot: shots.stats, backdrop: 'dark', tilt: 3, tag: 'STATISTIQUES',
      title: 'Vos progrès,\n*muscle par muscle*', chip: { value: '+12 %', label: 'de volume en 4 semaines', top: 1716, side: 'left' } },
    { id: '05-amis', shot: shots.friends, backdrop: 'gold', tilt: -3, tag: 'AMIS & COACH',
      title: 'Plus réguliers\n*à plusieurs*', chip: { value: '🔥 12 sem.', label: 'de streak partagé', top: 1420, side: 'right' } },
    { id: '06-regularite', shot: shots.streak, backdrop: 'dark', tilt: 3, tag: 'MOTIVATION',
      title: 'Restez régulier,\n*jour après jour*' },
    { id: '07-accueil', shot: shots.home, backdrop: 'cream', tilt: -3, tag: 'AU QUOTIDIEN',
      title: 'Votre séance du jour,\n*prête à démarrer*', chip: { value: '45 min', label: '6 exercices planifiés', top: 556, side: 'right' } },
  ]

  for (const frame of frames) {
    await exact.setContent(frameHtml(frame), { waitUntil: 'networkidle' })
    await exact.evaluate(() => document.fonts.ready)
    await exact.screenshot({ path: path.join(OUT, `${frame.id}.png`), type: 'png' })
    console.log('frame', frame.id)
  }

  await exact.setContent(closingHtml({ left: shots.diet, right: shots.overload }), { waitUntil: 'networkidle' })
  await exact.evaluate(() => document.fonts.ready)
  await exact.screenshot({ path: path.join(OUT, '08-tout-en-un.png'), type: 'png' })
  console.log('frame 08-tout-en-un')

  await browser.close()
  console.log('done →', OUT)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
