/**
 * Écrans de démonstration (390 × 844) et captures brutes, partagés par
 * `store-shots.mjs` (captures Play) et `promo-video.mjs` (vidéo promo).
 */
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { PALETTES } from './promo.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const ROOT = path.resolve(__dirname, '../../..')
const MAQUETTES = path.join(ROOT, 'design-handoff/maquettes')

export const C = PALETTES.dark
export const FONT =
  '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@500;600;700;800&display=swap"/>'

/* ---------- Écrans remplis (390 × 844) ---------- */

export const screenCss = `
  *{box-sizing:border-box;margin:0}
  body{width:390px;height:844px;overflow:hidden;background:${C.bg};color:${C.text};
    font-family:'Hanken Grotesk',system-ui,sans-serif;font-variant-numeric:tabular-nums}
  .page{padding:22px 20px;display:flex;flex-direction:column;gap:14px;height:100%}
  .eyebrow{font-size:12px;font-weight:600;letter-spacing:.12em;color:${C.accent}}
  .h1{font-size:28px;font-weight:700;line-height:1.15;letter-spacing:-.01em}
  .sub{font-size:13px;color:${C.text2};line-height:1.4}
  .card{background:${C.surface};border-radius:20px;padding:18px}
  .row{display:flex;align-items:center;justify-content:space-between;gap:12px}
  .pill{display:inline-flex;align-items:center;padding:5px 11px;border-radius:12px;font-size:12px;font-weight:600;background:${C.surface2};color:${C.accent}}
  .sage{color:${C.sage}}
  .cta{width:100%;min-height:54px;border:0;border-radius:27px;background:${C.ctaBg};color:${C.ctaFg};
    font:700 16px 'Hanken Grotesk';display:flex;align-items:center;justify-content:center;gap:8px}
  .tonal{min-height:44px;padding:0 18px;border:0;border-radius:22px;background:${C.surface2};color:${C.text};font:700 14px 'Hanken Grotesk'}
  .big{font-size:40px;font-weight:700;letter-spacing:-.02em;line-height:1}
`

export function ring({ size, stroke, pct, label, sub }) {
  const r = (size - stroke) / 2
  const len = 2 * Math.PI * r
  return `<div style="position:relative;width:${size}px;height:${size}px;flex:none">
    <svg width="${size}" height="${size}" style="transform:rotate(-90deg)">
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${C.surface2}" stroke-width="${stroke}"/>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${C.accent}" stroke-width="${stroke}"
        stroke-linecap="round" stroke-dasharray="${len}" stroke-dashoffset="${len * (1 - pct)}"/>
    </svg>
    <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center">
      <div style="font-size:${Math.round(size * 0.24)}px;font-weight:700;letter-spacing:-.02em">${label}</div>
      ${sub ? `<div style="font-size:12px;color:${C.text2};margin-top:2px">${sub}</div>` : ''}
    </div>
  </div>`
}

/** `validated` : nombre de séries validées sur l’exercice affiché (2 ou 3). */
export function workoutScreenHtml({ validated = 2 } = {}) {
  const stateOf = (n) => (n <= validated ? 'done' : n === validated + 1 ? 'current' : 'todo')
  const total = 6 + validated
  const set = (n, prev, kg, reps, state) => {
    const done = state === 'done'
    const current = state === 'current'
    const color = current ? C.accent : done ? C.text : C.text3
    const check = done
      ? `<span style="width:26px;height:26px;border-radius:13px;background:${C.sage};color:${C.bg};display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:800">✓</span>`
      : `<span ${current ? 'data-tap' : ''} style="width:26px;height:26px;border-radius:13px;border:2px solid ${current ? C.accent : C.line}"></span>`
    return `<div style="display:grid;grid-template-columns:26px 1fr 64px 56px 26px;gap:10px;align-items:center;padding:9px 0;
      ${current ? `background:color-mix(in srgb, ${C.accent} 12%, transparent);margin:0 -10px;padding:9px 10px;border-radius:12px` : ''}">
      <span style="font-weight:700;color:${color}">${n}</span>
      <span style="font-size:12px;color:${C.text3}">${prev}</span>
      <span style="font-size:17px;font-weight:700;color:${color}">${kg}</span>
      <span style="font-size:17px;font-weight:700;color:${color}">${reps}</span>
      ${check}
    </div>`
  }
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"/>${FONT}<style>${screenCss}</style></head><body>
  <div class="page">
    <div class="row">
      <div><div class="eyebrow">SÉANCE EN COURS</div><h1 class="h1" style="margin-top:6px">Haut du corps</h1></div>
      <span class="pill sage">● 24:36</span>
    </div>
    <div class="card row" style="gap:16px">
      ${ring({ size: 84, stroke: 8, pct: total / 14, label: `${Math.round((total / 14) * 100)} %` })}
      <div style="flex:1">
        <div class="big">${total}<span style="font-size:20px;color:${C.text2}"> / 14</span></div>
        <div class="sub" style="margin-top:6px">séries validées · 3 420 kg soulevés</div>
      </div>
    </div>
    <div class="card">
      <div class="row">
        <div style="font-size:18px;font-weight:700">Développé couché</div>
        <span class="pill">Record 85 kg</span>
      </div>
      <div style="display:grid;grid-template-columns:26px 1fr 64px 56px 26px;gap:10px;margin-top:14px;font-size:11px;font-weight:600;letter-spacing:.08em;color:${C.text3}">
        <span>#</span><span>PRÉC.</span><span>KG</span><span>REPS</span><span></span>
      </div>
      ${set(1, '80 kg × 8', '82,5', '8', stateOf(1))}
      ${set(2, '80 kg × 8', '82,5', '8', stateOf(2))}
      ${set(3, '80 kg × 7', '82,5', '7', stateOf(3))}
      ${set(4, '80 kg × 6', '82,5', '—', stateOf(4))}
    </div>
    <div class="card" style="background:${C.surface2}">
      <div class="row">
        <div><div class="eyebrow">REPOS</div><div class="sub" style="margin-top:4px">Ensuite : série 4 · Développé couché</div></div>
        <div class="big" style="color:${C.accent}">1:23</div>
      </div>
      <div style="height:6px;border-radius:3px;background:${C.line};margin-top:14px;overflow:hidden">
        <div style="width:38%;height:100%;background:${C.accent}"></div>
      </div>
      <div class="row" style="margin-top:14px;gap:8px">
        <button class="tonal" style="flex:1;background:${C.surface}">−15 s</button>
        <button class="tonal" style="flex:1;background:${C.surface}">+15 s</button>
        <button class="cta" style="flex:1.2;min-height:44px;font-size:14px">Passer</button>
      </div>
    </div>
    <div class="card row">
      <div><div style="font-size:16px;font-weight:700">Tirage vertical</div><div class="sub" style="margin-top:4px">4 séries · 60 kg × 10</div></div>
      <span class="pill">À suivre</span>
    </div>
  </div></body></html>`
}

/** `empty` : journée vierge (avant saisie), pour l’animation de remplissage. */
export function dietScreenHtml({ empty = false } = {}) {
  const macro = (name, value, goal, pct) => `<div style="flex:1">
      <div style="font-size:12px;font-weight:600;color:${C.accent}">${name}</div>
      <div style="height:6px;border-radius:3px;background:${C.surface2};margin:8px 0;overflow:hidden">
        <div style="width:${pct}%;height:100%;background:${C.accent}"></div></div>
      <div style="font-size:13px"><b>${value}</b><span style="color:${C.text3}"> / ${goal} g</span></div>
    </div>`
  const meal = (name, kcal, items) => `<div class="card row" style="padding:15px 18px">
      <div style="min-width:0"><div style="font-size:16px;font-weight:700">${name}</div>
        <div class="sub" style="margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${items}</div></div>
      <div style="text-align:right;flex:none"><div style="font-size:17px;font-weight:700">${kcal}</div><div style="font-size:11px;color:${C.text3}">kcal</div></div>
    </div>`
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"/>${FONT}<style>${screenCss}</style></head><body>
  <div class="page">
    <div class="row">
      <div><div class="eyebrow">DIÈTE</div><h1 class="h1" style="margin-top:6px">Aujourd’hui</h1></div>
      <span class="pill sage">🔥 ${empty ? 11 : 12} jours suivis</span>
    </div>
    <div class="card">
      <div class="row" style="gap:18px">
        ${ring({ size: 132, stroke: 12, pct: empty ? 0 : 0.7, label: empty ? '2 633' : '786', sub: 'kcal restantes' })}
        <div style="flex:1;display:flex;flex-direction:column;gap:14px">
          <div><div class="sub">Consommées</div><div style="font-size:22px;font-weight:700">${empty ? '0' : '1 847'} kcal</div></div>
          <div><div class="sub">Objectif</div><div style="font-size:22px;font-weight:700">2 633 kcal</div></div>
        </div>
      </div>
      <div class="row" style="margin-top:18px;gap:14px;align-items:flex-start">
        ${macro('Protéines', empty ? 0 : 148, 197, empty ? 0 : 75)}${macro('Glucides', empty ? 0 : 182, 263, empty ? 0 : 69)}${macro('Lipides', empty ? 0 : 54, 88, empty ? 0 : 61)}
      </div>
    </div>
    <div class="row" style="gap:10px">
      <button class="cta" data-tap style="flex:1.5">＋ Ajouter un repas</button>
      <button class="tonal" style="flex:1;min-height:54px;border-radius:27px">▥ Scanner</button>
    </div>
    ${meal('Petit déjeuner', empty ? '—' : 527, empty ? 'À ajouter' : 'Flocons d’avoine · Skyr · Banane')}
    ${meal('Déjeuner', empty ? '—' : 742, empty ? 'À ajouter' : 'Poulet · Riz basmati · Brocolis')}
    ${meal('Collation', empty ? '—' : 578, empty ? 'À ajouter' : 'Whey · Amandes · Pomme')}
    ${meal('Dîner', '—', 'À ajouter')}
  </div></body></html>`
}

/* ---------- Captures brutes ---------- */

/** Centre de l’élément `[data-tap]` de l’écran courant, en fractions (0–1) — pour l’animation de tap. */
export async function tapPoint(page) {
  return page.evaluate(() => {
    const box = document.querySelector('[data-tap]')?.getBoundingClientRect()
    return box
      ? { x: (box.x + box.width / 2) / innerWidth, y: (box.y + box.height / 2) / innerHeight }
      : null
  })
}

export async function shootHtml(page, html) {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.setContent(html, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  return page.screenshot({ type: 'png' })
}

/** Maquette du design-handoff, avec remplacement de textes de démo trop « vides ». */
export async function shootMaquette(page, file, replacements = {}) {
  await page.setViewportSize({ width: 450, height: 900 })
  await page.goto(pathToFileURL(path.join(MAQUETTES, file)).href, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1500)
  await page.evaluate((map) => {
    const walk = (node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        let text = node.textContent ?? ''
        for (const [from, to] of Object.entries(map)) {
          // Clé « =x » : remplace seulement un nœud dont le texte vaut exactement x.
          if (from.startsWith('=')) {
            if (text.trim() === from.slice(1)) text = to
          } else {
            text = text.replaceAll(from, to)
          }
        }
        node.textContent = text
        return
      }
      for (const child of [...node.childNodes]) walk(child)
    }
    walk(document.body)
    // Barres de progression vides des maquettes : remplies à 70 % (cohérent avec 1 847 / 2 633 kcal).
    for (const bar of document.querySelectorAll('[role="progressbar"][aria-valuenow="0"]')) {
      bar.style.overflow = 'hidden'
      const fill = document.createElement('div')
      fill.style.cssText = 'width:70%;height:100%;border-radius:4px;background:var(--accent, #D8B26E)'
      bar.appendChild(fill)
    }
  }, replacements)
  const box = await page.locator('.theme').first().boundingBox()
  if (!box) throw new Error(`No .theme box for ${file}`)
  return page.screenshot({ type: 'png', clip: { x: box.x, y: box.y, width: Math.ceil(box.width), height: Math.ceil(box.height) } })
}

/* ---------- Habillage commun (captures + vidéo) ---------- */

/** Fonds de visuel : alternance pour rythmer le carrousel Play. */
export const BACKDROPS = {
  dark: { bg: C.bg, text: C.text, hi: C.accent, sub: C.text2, bezel: '#0F1319', arc: C.accent, chipBg: C.accent, chipFg: C.bg, tagBg: C.surface, tagFg: C.accent },
  gold: { bg: C.accent, text: '#1A1B1F', hi: '#FFFEFB', sub: '#3A2F17', bezel: '#0F1319', arc: '#1A1B1F', chipBg: '#1A1B1F', chipFg: C.accent, tagBg: '#1A1B1F', tagFg: C.accent },
  cream: { bg: '#F2ECDF', text: '#1A1B1F', hi: '#8A6A2C', sub: '#4C4942', bezel: '#0F1319', arc: '#8A6A2C', chipBg: '#1A1B1F', chipFg: '#F2ECDF', tagBg: '#1A1B1F', tagFg: C.accent },
}

export const dataUrl = (buf) => `data:image/png;base64,${buf.toString('base64')}`

/** `*mot*` → mis en avant dans la couleur d’accent du fond. */
export function titleHtml(title) {
  return title
    .split('\n')
    .map((line) => `<div>${line.replace(/\*([^*]+)\*/g, '<em>$1</em>')}</div>`)
    .join('')
}

export const ARC_SVG = (color) => `<svg class="arc" viewBox="0 0 100 100" fill="none" aria-hidden="true">
  <circle cx="50" cy="50" r="46" stroke="${color}" stroke-width="2.4"/>
  <path d="M82.5 17.5 A46 46 0 1 0 60 94.9" stroke="${color}" stroke-width="6" stroke-linecap="round"/>
</svg>`
