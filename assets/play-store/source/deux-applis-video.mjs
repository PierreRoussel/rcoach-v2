/**
 * Short « Une appli au lieu de deux » — 1080 × 1920, 22 s, 60 i/s, voix off féminine synthétique (voix E, siwis)
 * et bruitages d'animation synthétisés (`deux-applis-sfx.mjs`), sans musique.
 * Format repris des avis « la meilleure appli » (promesse nette, puis l'appli montrée à l'écran),
 * sans visage, sans appli concurrente (ni nom, ni logo, ni capture) et sans comparaison chiffrée.
 * Style volontairement « créateur » plutôt que pub : coupes sèches en panoramique filé, mots qui tombent
 * au moment où la voix les dit, zooms caméra et entourages au feutre sur l'appli, léger tremblé et grain.
 *
 * Usage :
 *   node assets/play-store/source/deux-applis-video.mjs                          # MP4
 *   node assets/play-store/source/deux-applis-video.mjs --frames=1,9,15 --out=… # images fixes (PNG)
 * Voix off (à générer avant le MP4) : voir deux-applis-voix/README.md
 * Sortie : assets/play-store/video/rcoach-deux-applis-1080x1920.mp4
 *
 * Ce qui est montré = ce que fait l'appli (vérifié dans src/, décembre 2026) :
 *   - accueil (`src/routes/app/index.tsx`) : « Bonjour, {prénom} », carte « SÉANCE DU JOUR » + « Démarrer la séance »
 *     (`HomeSessionHero.tsx`), boutons « Objectif » / « Calendrier », « Objectif poids », carte « Diète aujourd'hui »
 *     avec « N kcal restantes », « N consommées », « Objectif N » ;
 *   - repas en une phrase (`AiMealEntrySheet.tsx`) : « Décrire mon repas », « Écris ou dicte ton repas en une phrase. »,
 *     « Analyser », « N analyses restantes aujourd'hui » (3 par jour pour tous, `contract.ts`), puis « Vérifie ton repas » ;
 *     valeurs des aliments : table Ciqual de l'Anses (mêmes valeurs que `breakfast-duel-video.mjs`) ;
 *   - bouton « Scanner » (code-barres, `FoodSearchList.tsx`, non réservé au Premium) ;
 *   - « Gratuit » : formule gratuite = suivi des séances + journal nutrition (`plans.ts`) ;
 *     fiche Play : « Gratuit pour démarrer » (`listing-fr.md`). « Sans publicité » n'est pas dit (non confirmé).
 *   Non montré : l'import d'historique CSV (il ne lit que l'export d'une appli concurrente, nommée dans l'écran).
 */
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { synthesizeSfx } from './deux-applis-sfx.mjs'
import { BACKDROPS, C, FONT, ROOT } from './store-screens.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const OUT = path.resolve(__dirname, '../video')
const SFX_FILE = path.join(OUT, 'rcoach-deux-applis-sfx.wav')
const VIDEO_FILE = path.join(OUT, 'rcoach-deux-applis-1080x1920.mp4')
/** Voix off générée par `deux-applis-voix/build-voice.ps1` (voix E), déjà calée sur le montage. */
const VOICE_FILE = path.join(OUT, 'rcoach-deux-applis-voix.wav')
const FPS = 60
const W = 1080
const H = 1920

/* ---------- Données de démonstration ---------- */

/** Ciqual (Anses), pour 100 g — mêmes références que `breakfast-duel-video.mjs`. */
const MEAL = [
  { said: 'bol de granola 60 g', name: 'Muesli croustillant aux fruits', grams: 60, kcal100: 442 },
  { said: 'fromage blanc 0 % 150 g', name: 'Fromage blanc, nature, 0 % MG', grams: 150, kcal100: 48.4 },
  { said: 'une banane', name: 'Banane, chair sans peau, crue', grams: 120, kcal100: 87.6 },
  { said: 'une cuillère de miel', name: 'Miel', grams: 15, kcal100: 331 },
].map((entry) => ({ ...entry, kcal: (entry.kcal100 * entry.grams) / 100 }))
const MEAL_KCAL = Math.round(MEAL.reduce((total, entry) => total + entry.kcal, 0))
/** Journée fictive de l'accueil (cohérente avec les captures Play : 1 847 / 2 633 kcal). */
const DAY = { target: 2633, consumed: 1847 }

/* ---------- Montage : coupes sur des multiples de 2 s, animations calées sur les mots de la voix ---------- */

const T = { hook: 0, home: 4, meal: 8, scan: 12, free: 14, ask: 18, end: 22 }
/** Début des mots-clés dans `rcoach-deux-applis-voix.wav` (faster-whisper, horodatage par mot). */
const V = {
  appli: 0.3, muscu: 0.82, autre: 1.44, calories: 2.14, etSi: 2.64, tout: 2.88, seule: 3.7,
  seance: 5.68, caloriesRestantes: 6.86,
  repas: 8.2, unePhrase: 9.32, caloriesMacros: 10.2,
  scanne: 13.24, seances: 14.18, repasFree: 14.8, gratuit: 15.68, pourDemarrer: 15.96,
  utilises: 18.8, combien: 19.42,
}
const CREAM = BACKDROPS.cream
const GOLD = BACKDROPS.gold
const DARK = BACKDROPS.dark
const INK = '#1A1B1F'
const PAPER = '#FFFEFB'
const FLAME = '#C9633A'
const SPRING = 'cubic-bezier(.3,1.75,.45,1)'
const at = (seconds) => `animation-delay:${seconds.toFixed(2)}s`
const fr = (value) => Math.round(value).toLocaleString('fr-FR').replace(/\u202f/g, ' ')

/** Bruitages (synthétisés) et secousses de caméra, remplis au fil des scènes. */
const SFX = []
const SHAKES = []
const sfx = (type, t, extra = {}) => SFX.push({ type, t, ...extra })
const shake = (t, amount = 16) => SHAKES.push({ t, a: amount })

/* ---------- Éléments graphiques ---------- */

/** Monogramme (C jauge + R) — même géométrie que `assets/brand/icon/` et `promo-video.mjs`. */
function brandMark({ track, gauge, r, drawAt, cls = 'mark', still = false }) {
  const stroke = (d, color, width, extra = '') =>
    `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`
  const draw = (delay) => (still ? '' : `pathLength="1" class="draw" style="animation-delay:${(drawAt + delay).toFixed(2)}s"`)
  return `<svg class="${cls}" viewBox="22 30 64 48" aria-hidden="true">
    ${stroke('M68.14,39.86 A20,20 0 1,0 68.14,68.14', track, 5.5, 'stroke-opacity=".22"')}
    ${stroke('M68.14,39.86 A20,20 0 1,0 44,71.32', gauge, 5.5, draw(0))}
    ${stroke('M45.7,45.1 H56.45 A5,5 0 0,1 56.45,55.1 H51.7', r, 3, draw(0.22))}
    ${stroke('M58,55.2 L62.4,62.9', r, 3, draw(0.36))}
  </svg>`
}

/**
 * Titre en « stickers » : chaque mot tombe (impact + bruitage) à son temps.
 * lines : [[mot, t], …] par ligne ; `hi` met la ligne en couleur d'accent.
 */
function slamTitle(lines, { bg, fg, hiBg, hiFg, sound = true, cls = '' }) {
  return `<div class="slamt ${cls}">${lines
    .map(({ words, hi = false, tilt = 0 }) => `<div class="sline" style="--tilt:${tilt}deg">${words
      .map(([word, t], k) => {
        if (sound) sfx(k === 0 ? 'slam' : 'pop', t, k === 0 ? { gain: 0.55 } : { f: 620, gain: 0.35 })
        return `<span class="sw" style="background:${hi ? hiBg : bg};color:${hi ? hiFg : fg};${at(t)}">${word}</span>`
      })
      .join('')}</div>`)
    .join('')}</div>`
}

function burst(color, delay) {
  const dots = Array.from({ length: 10 }, (_, i) => `<i style="--a:${i * 36 + 8}deg"></i>`).join('')
  return `<div class="burst" style="color:${color};--d:${delay.toFixed(2)}s">${dots}</div>`
}

/**
 * Mise en avant d'une carte : contour arrondi qui se trace d'un trait continu autour de la carte,
 * puis halo qui pulse une fois. Géométrie en CSS (rect x/y/width/height/rx) pour suivre la taille de la carte.
 */
function scribble(color, t) {
  sfx('scribble', t, { dur: 0.32 })
  return `<div class="hl" style="--c:${color}" aria-hidden="true">
    <div class="hlglow" style="${at(t + 0.3)}"></div>
    <svg class="hlsvg"><rect class="hlrect" pathLength="1" style="${at(t)}"/></svg>
  </div>`
}

/** Mouvement de caméra : [{ t, d, s, x, y }] → transform = translate(x, y) scale(s), origine en haut à gauche. */
const cam = (keys) => `data-cam='${JSON.stringify(keys)}'`
/** Clé de caméra qui amène le point (px, py) de la page en (cx, cy) avec le facteur s. */
const focus = (t, d, s, [px, py], [cx, cy]) => ({ t, d, s, x: cx - px * s, y: cy - py * s })

const dumbbell = (color) => `<svg viewBox="0 0 100 100" aria-hidden="true">
  <rect x="8" y="34" width="12" height="32" rx="5" fill="${color}"/><rect x="21" y="24" width="13" height="52" rx="5" fill="${color}"/>
  <rect x="33" y="45" width="34" height="10" rx="4" fill="${color}"/>
  <rect x="66" y="24" width="13" height="52" rx="5" fill="${color}"/><rect x="80" y="34" width="12" height="32" rx="5" fill="${color}"/></svg>`

const flame = (color) => `<svg viewBox="0 0 100 100" aria-hidden="true">
  <path d="M52 8 C56 26 76 36 76 60 C76 78 64 90 50 90 C36 90 24 78 24 62 C24 48 32 40 38 32 C40 42 44 48 50 50 C48 36 50 20 52 8 Z" fill="${color}"/>
  <path d="M50 58 C56 64 60 68 60 76 C60 82 56 86 50 86 C44 86 40 82 40 76 C40 70 44 66 50 58 Z" fill="#FFFEFB" opacity=".9"/></svg>`

/** Code-barres décoratif (motif déterministe, aucun produit réel). */
function barcodeSvg() {
  let x = 0
  const bars = []
  const widths = [3, 1, 2, 1, 1, 3, 2, 1, 1, 2, 3, 1, 2, 2, 1, 1, 3, 1, 2, 1, 1, 2, 3, 1, 1, 2, 1, 3, 2, 1, 1, 2, 1, 1, 3, 2]
  widths.forEach((width, i) => {
    if (i % 2 === 0) bars.push(`<rect x="${x * 6}" y="0" width="${width * 6}" height="${i < 2 || i > 33 ? 150 : 132}" fill="${INK}"/>`)
    x += width
  })
  return `<svg viewBox="0 0 ${x * 6} 150" class="bars" aria-hidden="true">${bars.join('')}</svg>`
}

/* ---------- Écrans RCoach (390 × 844, rendus en direct dans le téléphone) ---------- */

const PHONE = { w: 700, left: 190, top: 430, tilt: -2 }
const PHONE_H = Math.round((PHONE.w - 28) * (844 / 390) + 28)
const SCALE = (PHONE.w - 28) / 390
/** Point de l'écran de l'appli (coordonnées 390 × 844) → point de la page. */
const onPage = ([ax, ay]) => [PHONE.left + 14 + ax * SCALE, PHONE.top + 14 + ay * SCALE]

function homeScreen() {
  const pct = (DAY.consumed / DAY.target) * 100
  return `<div class="app"><div class="sc">
    <div class="row" style="justify-content:flex-start;gap:12px">
      <div class="avatar">L</div>
      <div style="flex:1"><div style="font-size:16px;font-weight:700">Bonjour, Léa</div><div class="t2" style="font-size:13px">Jeudi 18 décembre</div></div>
      <div class="ibtn">▦</div>
    </div>
    <div class="card">
      ${scribble(C.accent, V.seance)}
      <div class="eyebrow">SÉANCE DU JOUR</div>
      <div style="font-size:28px;font-weight:700;letter-spacing:-.01em;margin-top:6px">Haut du corps</div>
      <div class="t2" style="font-size:14px;margin-top:4px">18h30</div>
      <div class="pillcta">▶ Démarrer la séance</div>
    </div>
    <div class="row" style="gap:12px"><div class="tonal">◎ Objectif</div><div class="tonal">▦ Calendrier</div></div>
    <div class="card row" style="padding:16px 20px">
      <div><div style="font-size:16px;font-weight:700">Objectif poids</div><div class="t2" style="font-size:14px;margin-top:2px">68,0 → 64,0 kg</div></div>
      <div class="define">Voir</div>
    </div>
    <div class="card">
      ${scribble(C.sage, V.caloriesRestantes)}
      <div class="row"><div style="font-size:16px;font-weight:700">Diète aujourd’hui</div><div class="define" style="color:${C.sage}">＋ Ajouter</div></div>
      <div style="display:flex;align-items:baseline;gap:8px;margin-top:16px">
        <span style="font-size:28px;font-weight:700">${fr(DAY.target - DAY.consumed)}</span>
        <span class="t2" style="font-size:14px">kcal restantes</span>
      </div>
      <div class="pbar"><div class="pfill" style="width:${pct.toFixed(1)}%;${at(V.caloriesRestantes)}"></div></div>
      <div class="row t2" style="font-size:13px;margin-top:8px"><span>${fr(DAY.consumed)} consommées</span><span>Objectif ${fr(DAY.target)}</span></div>
    </div>
  </div></div>`
}

const MEAL_T = { type: T.meal + 0.25, typeDur: 0.9, tap: T.meal + 1.28, swap: T.meal + 1.42, cards: T.meal + 1.5, cta: T.meal + 2.75 }

function mealScreens() {
  const sentence = MEAL.map((entry) => entry.said).join(', ')
  sfx('type', MEAL_T.type, { dur: MEAL_T.typeDur })
  sfx('tap', MEAL_T.tap)
  sfx('swoosh', MEAL_T.swap)
  const cards = MEAL.map((entry, i) => {
    sfx('pop', MEAL_T.cards + i * 0.13, { f: 700 + i * 120, gain: 0.4 })
    return `<div class="rcard pop" style="${at(MEAL_T.cards + i * 0.13)}">
      <div class="rrow"><span class="check">✓</span>
        <div style="flex:1;min-width:0"><div class="said">« ${entry.said} »</div><div class="fname">${entry.name}</div></div>
        <div class="rk">${fr(entry.kcal)} kcal</div></div>
      <div class="grams"><span>${entry.grams}</span> g</div>
    </div>`
  }).join('')
  sfx('ding', MEAL_T.cta)
  return `<div class="app">
    <div class="sc">
      <div class="top"><span class="x">✕</span><div><div class="st">Décrire mon repas</div><div class="sd">Écris ou dicte ton repas en une phrase.</div></div></div>
      <div class="lab">Ton repas</div>
      <div class="ta"><span data-type='${JSON.stringify({ text: sentence.charAt(0).toUpperCase() + sentence.slice(1), start: MEAL_T.type, duration: MEAL_T.typeDur })}'></span></div>
      <div class="hint">Ton texte est envoyé à un service d’IA tiers pour analyse. Il n’est pas conservé.</div>
      <div class="cta" style="margin-top:22px">Analyser</div>
      <div class="quota">3 analyses restantes aujourd’hui</div>
    </div>
    <div class="sc swap" style="${at(MEAL_T.swap)}">
      <div class="top"><span class="x">✕</span><div><div class="st">Vérifie ton repas</div><div class="sd">Ajuste les aliments et les quantités avant de les ajouter.</div></div></div>
      ${cards}
      <div class="cta pop" style="${at(MEAL_T.cta)}">Ajouter (4 aliments · ${fr(MEAL_KCAL)} kcal)</div>
    </div>
  </div>`
}

/* ---------- Scènes ---------- */

/** Scène : entrée en panoramique filé (sauf la première), sortie filée juste avant la coupe suivante. */
function scene({ start, end, bg, fg, dir = 1, body }) {
  if (start > 0) sfx('whoosh', start, { up: dir > 0 })
  const enter = start > 0 ? `animation:whipin .2s cubic-bezier(.15,.85,.25,1);${at(start - 0.04)}` : 'animation:none'
  return `<section class="scene" style="background:${bg};color:${fg};--dir:${dir};${enter}">
    <div class="stage" style="--dir:${dir};${at(end - 0.13)}">${body}</div>
  </section>`
}

const STK_CREAM = { bg: INK, fg: CREAM.bg, hiBg: C.accent, hiFg: INK }
const STK_DARK = { bg: PAPER, fg: INK, hiBg: C.accent, hiFg: INK }
const STK_GOLD = { bg: INK, fg: PAPER, hiBg: PAPER, hiFg: INK }

function hookScene() {
  const merge = V.seule - 0.15
  sfx('pop', V.appli, { f: 760 })
  sfx('pop', V.autre, { f: 900 })
  sfx('pop', V.muscu, { f: 1100, gain: 0.3 })
  sfx('pop', V.calories, { f: 1200, gain: 0.3 })
  sfx('whoosh', V.etSi + 0.25, { dur: 0.5, up: true, gain: 0.4 })
  sfx('slam', merge, { gain: 0.7 })
  sfx('ding', merge + 0.05)
  sfx('pop', merge + 0.25, { f: 980 })
  sfx('pop', merge + 0.38, { f: 1150 })
  shake(0, 10)
  shake(merge, 22)
  const titleA = slamTitle([{ words: [['Deux', 0]], tilt: -3 }, { words: [['applis ?', 0.22]], hi: true, tilt: 2 }], STK_CREAM)
  const titleB = slamTitle(
    [{ words: [['Tout', V.tout], ['au', V.tout + 0.12]], tilt: -2 }, { words: [['même', V.tout + 0.28], ['endroit', V.tout + 0.42]], hi: true, tilt: 2 }],
    STK_CREAM,
  )
  return scene({
    start: T.hook, end: T.home, bg: CREAM.bg, fg: CREAM.text, body: `
      <div class="copy"><div class="gone" style="${at(V.etSi - 0.05)}">${titleA}</div></div>
      <div class="copy">${titleB}</div>
      <div class="mtile l" style="${at(V.etSi + 0.1)}"><div class="tile pop" style="background:${INK};${at(V.appli)}">${dumbbell(C.accent)}</div>
        <div class="tlab"><span class="pop" style="${at(V.muscu)}">Muscu</span></div></div>
      <div class="mtile r" style="${at(V.etSi + 0.1)}"><div class="tile pop" style="background:${PAPER};--tilt:4deg;${at(V.autre)}">${flame(FLAME)}</div>
        <div class="tlab"><span class="pop" style="${at(V.calories)}">Calories</span></div></div>
      <div class="big pop" style="background:${C.accent};${at(merge)}">${burst(INK, merge)}
        ${brandMark({ track: INK, gauge: INK, r: INK, drawAt: merge, cls: 'bigmark', still: true })}
        <div class="badge b1 pop" style="background:${INK};${at(merge + 0.25)}">${dumbbell(C.accent)}</div>
        <div class="badge b2 pop" style="background:${PAPER};${at(merge + 0.38)}">${flame(FLAME)}</div>
      </div>`,
  })
}

function phone(screen, extra = '') {
  return `<div class="phone pop-up" style="${extra}"><div class="bezel"><div class="screen">${screen}</div></div></div>`
}

function homeScene() {
  const s = T.home
  sfx('slam', s + 0.05, { gain: 0.45 })
  const session = onPage([195, 178])
  const diet = onPage([195, 517])
  const keys = [
    { t: s, d: 0.01, s: 1, x: 0, y: 0 },
    focus(V.seance - 0.12, 0.3, 1.38, session, [540, 900]),
    focus(V.caloriesRestantes - 0.15, 0.32, 1.38, diet, [540, 1030]),
    { t: T.meal - 0.55, d: 0.3, s: 1.02, x: -11, y: -20 },
  ]
  sfx('whoosh', V.seance - 0.05, { dur: 0.25, up: true, gain: 0.25 })
  sfx('whoosh', V.caloriesRestantes - 0.05, { dur: 0.25, up: false, gain: 0.25 })
  return scene({
    start: s, end: T.meal, bg: GOLD.bg, fg: GOLD.text, dir: 1, body: `
      <div class="camwrap" ${cam(keys)}>${phone(homeScreen(), at(s + 0.02))}</div>
      <div class="copy" style="top:120px">${slamTitle(
        [{ words: [['Séance', V.seance]], tilt: -2 }, { words: [['+', V.caloriesRestantes], ['calories', V.caloriesRestantes + 0.1]], hi: true, tilt: 2 }],
        STK_GOLD,
      )}</div>`,
  })
}

function mealScene() {
  const s = T.meal
  sfx('slam', s + 0.05, { gain: 0.45 })
  const cards = onPage([195, 260])
  const keys = [
    { t: s, d: 0.01, s: 1, x: 0, y: 0 },
    focus(V.caloriesMacros - 0.1, 0.32, 1.3, cards, [540, 1000]),
    { t: T.scan - 0.55, d: 0.3, s: 1, x: 0, y: 0 },
  ]
  sfx('whoosh', V.caloriesMacros - 0.05, { dur: 0.25, up: true, gain: 0.25 })
  shake(MEAL_T.cta, 8)
  return scene({
    start: s, end: T.scan, bg: DARK.bg, fg: DARK.text, dir: -1, body: `
      <div class="camwrap" ${cam(keys)}><div class="phone pop-up" style="${at(s + 0.02)}"><div class="bezel"><div class="screen">${mealScreens()}
        <div class="tap" style="left:50%;top:46.5%;${at(MEAL_T.tap)}"></div></div></div></div></div>
      <div class="copy" style="top:120px">${slamTitle(
        [{ words: [['Une', V.unePhrase], ['phrase', V.unePhrase + 0.12]], tilt: -2 }, { words: [['suffit', V.unePhrase + 0.4]], hi: true, tilt: 3 }],
        STK_DARK,
      )}</div>`,
  })
}

function scanScene() {
  const s = T.scan
  const read = V.scanne
  sfx('slam', s + 0.12, { gain: 0.6 })
  sfx('pop', s + 0.3, { f: 700 })
  sfx('whoosh', s + 0.55, { dur: 0.6, up: true, gain: 0.18 })
  sfx('beep', read)
  sfx('pop', read + 0.02, { f: 1250, gain: 0.35 })
  shake(s + 0.12, 14)
  shake(read, 12)
  return scene({
    start: s, end: T.free, bg: CREAM.bg, fg: CREAM.text, dir: 1, body: `
      <div class="copy">${slamTitle(
        [{ words: [['Scanne', s + 0.05], ['le', s + 0.17]], tilt: -2 }, { words: [['code-barres', s + 0.32]], hi: true, tilt: 2 }],
        { ...STK_CREAM, sound: false },
      )}</div>
      <div class="pack drop" style="${at(s + 0.05)}">
        <div class="packtop"></div>
        <div class="label">${barcodeSvg()}</div>
        <div class="frame" style="${at(s + 0.4)}">
          <i class="c1"></i><i class="c2"></i><i class="c3"></i><i class="c4"></i>
          <div class="laser" style="${at(s + 0.55)}"></div>
          <div class="ok" style="${at(read)}"></div>
        </div>
        <div class="okdot pop" style="${at(read)}">${burst(C.sage, read)}✓</div>
      </div>
      <div class="scanbtn pop" style="${at(s + 0.3)}">▥ Scanner</div>`,
  })
}

function checkBadge(label, color, delay) {
  sfx('pop', delay, { f: 820 })
  sfx('ding', delay + 0.1, { f: label === 'Repas' ? 1568 : 1318 })
  return `<div class="okcol pop" style="${at(delay)}">
    <div class="okbig" style="background:${color}">${burst(color, delay)}
      <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M12 25 L21 34 L37 15" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" pathLength="1" class="draw" style="${at(delay + 0.1)}"/></svg>
    </div>
    <div class="oklab">${label}</div>
  </div>`
}

function freeScene() {
  const s = T.free
  shake(V.gratuit, 20)
  const keys = [{ t: s, d: 0.01, s: 1, x: 0, y: 0 }, { t: s + 0.2, d: T.ask - s - 0.4, s: 1.06, x: -32, y: -50 }]
  return scene({
    start: s, end: T.ask, bg: GOLD.bg, fg: GOLD.text, dir: -1, body: `
      <div class="camwrap" ${cam(keys)}>
        <div class="oks">${checkBadge('Séances', PAPER, V.seances)}${checkBadge('Repas', PAPER, V.repasFree)}</div>
      </div>
      <div class="copy" style="top:300px">${slamTitle(
        [{ words: [['Gratuit', V.gratuit]], hi: true, tilt: -3 }, { words: [['pour', V.pourDemarrer], ['démarrer', V.pourDemarrer + 0.12]], tilt: 2 }],
        STK_GOLD,
      )}</div>`,
  })
}

function askScene() {
  const s = T.ask
  shake(V.combien, 18)
  sfx('pop', V.combien + 0.5, { f: 700 })
  sfx('pop', V.combien + 0.68, { f: 880 })
  sfx('chime', V.combien + 1.15)
  return scene({
    start: s, end: T.end + 1, bg: DARK.bg, fg: DARK.text, dir: 1, body: `
      <div class="copy" style="top:260px">${slamTitle(
        [{ words: [['Tu', V.utilises - 0.1], ['en', V.utilises], ['utilises', V.utilises + 0.12]], tilt: -2 }, { words: [['combien ?', V.combien]], hi: true, tilt: 2 }],
        STK_DARK,
      )}</div>
      <div class="choices">
        <div class="choice pop" style="background:${C.accent};color:${C.bg};--tilt:-6deg;${at(V.combien + 0.5)}">1</div>
        <div class="choice pop" style="background:${C.surface2};color:${C.text};--tilt:5deg;${at(V.combien + 0.68)}">2</div>
      </div>
      <div class="brand pop" style="${at(V.combien + 1.15)}">${brandMark({ track: C.text, gauge: C.accent, r: C.text, drawAt: V.combien + 1.2 })}<div class="wordmark">rcoach</div></div>`,
  })
}

/* ---------- Page ---------- */

function css() {
  return `
  *{box-sizing:border-box;margin:0}
  body{width:${W}px;height:${H}px;overflow:hidden;position:relative;background:${INK};
    font-family:'Hanken Grotesk',system-ui,sans-serif;font-variant-numeric:tabular-nums}
  *,*::before,*::after{animation-play-state:paused !important;animation-fill-mode:both !important}
  #world{position:absolute;inset:0;transform-origin:50% 50%}
  .scene{position:absolute;inset:0;overflow:hidden}
  @keyframes whipin{from{transform:translateX(calc(var(--dir) * 150%)) skewX(calc(var(--dir) * -9deg));filter:blur(26px)}to{transform:none;filter:none}}
  .stage{position:absolute;inset:0;animation:whipout .13s cubic-bezier(.6,0,.9,.4)}
  @keyframes whipout{to{transform:translateX(calc(var(--dir) * -60%));filter:blur(22px)}}
  .copy{position:absolute;left:40px;right:40px;top:200px;text-align:center}
  .slamt{display:flex;flex-direction:column;align-items:center;gap:14px}
  .sline{display:flex;gap:16px;justify-content:center;transform:rotate(var(--tilt))}
  .sw{display:inline-block;font-size:118px;font-weight:800;line-height:1;letter-spacing:-.035em;padding:14px 30px 22px;border-radius:26px;
    animation:slam .3s cubic-bezier(.2,1.5,.4,1)}
  @keyframes slam{from{opacity:0;transform:scale(2.3) rotate(-6deg)}45%{opacity:1}to{opacity:1;transform:none}}
  .gone{animation:gone .14s ease-in}
  @keyframes gone{to{opacity:0;transform:scale(.7) translateY(-60px)}}
  .pop{display:inline-block;animation:pop .4s ${SPRING}}
  @keyframes pop{from{opacity:0;transform:scale(.2) rotate(-14deg)}to{opacity:1;transform:rotate(var(--tilt,0deg))}}
  .drop{animation:drop .32s cubic-bezier(.3,1.4,.5,1)}
  @keyframes drop{from{transform:translateY(-1200px) rotate(-20deg)}to{transform:rotate(var(--tilt,0deg))}}

  .mtile{position:absolute;top:760px;width:330px;display:flex;flex-direction:column;align-items:center;gap:30px}
  .mtile.l{left:95px;animation:inl .55s cubic-bezier(.7,0,.3,1)}
  .mtile.r{left:655px;animation:inr .55s cubic-bezier(.7,0,.3,1)}
  @keyframes inl{70%{opacity:1}to{transform:translate(280px,40px) scale(.55) rotate(25deg);opacity:0}}
  @keyframes inr{70%{opacity:1}to{transform:translate(-280px,40px) scale(.55) rotate(-25deg);opacity:0}}
  .tile{width:330px;height:330px;border-radius:84px;display:flex;align-items:center;justify-content:center}
  .tile svg{width:200px;height:200px}
  .tlab{font-size:64px;font-weight:800;color:${INK};height:80px}
  .big{position:absolute;left:310px;top:760px;width:460px;height:460px;border-radius:118px;display:flex;align-items:center;justify-content:center;--tilt:-3deg}
  .bigmark{width:300px;height:auto}
  .badge{position:absolute;width:150px;height:150px;border-radius:42px;display:flex;align-items:center;justify-content:center;border:10px solid ${CREAM.bg}}
  .badge svg{width:90px;height:90px}
  .b1{left:-60px;bottom:-40px;--tilt:-10deg}
  .b2{right:-60px;bottom:-40px;--tilt:10deg}

  .camwrap{position:absolute;left:0;top:0;width:${W}px;height:${H}px;transform-origin:0 0}
  .phone{position:absolute;left:${PHONE.left}px;top:${PHONE.top}px;width:${PHONE.w}px;height:${PHONE_H}px;--tilt:${PHONE.tilt}deg}
  .pop-up{animation:up .42s cubic-bezier(.2,1.2,.3,1)}
  @keyframes up{from{transform:translateY(1300px) rotate(14deg)}to{transform:rotate(var(--tilt))}}
  .bezel{width:100%;height:100%;border-radius:60px;padding:14px;background:#0F1319}
  .screen{position:relative;width:100%;height:100%;border-radius:48px;overflow:hidden;background:${C.bg}}
  .app{position:absolute;left:0;top:0;width:390px;height:844px;transform:scale(${SCALE.toFixed(4)});transform-origin:0 0;color:${C.text}}
  .sc{position:absolute;inset:0;background:${C.bg};padding:24px 18px;display:flex;flex-direction:column;gap:14px}
  .row{display:flex;align-items:center;justify-content:space-between;gap:12px}
  .t2{color:${C.text2}}
  .avatar{width:48px;height:48px;border-radius:24px;background:${C.surface2};color:${C.accent};display:flex;align-items:center;justify-content:center;font-weight:800;font-size:20px;flex:none}
  .ibtn{width:40px;height:40px;border-radius:20px;background:${C.surface};display:flex;align-items:center;justify-content:center;color:${C.text2};font-size:16px}
  .card{position:relative;background:${C.surface};border-radius:20px;padding:20px}
  .eyebrow{font-size:12px;font-weight:600;letter-spacing:.12em;color:${C.accent}}
  .pillcta{margin-top:16px;min-height:52px;border-radius:26px;background:${C.ctaBg};color:${C.ctaFg};font-size:16px;font-weight:700;display:flex;align-items:center;justify-content:center}
  .tonal{flex:1;min-height:48px;border-radius:24px;background:${C.surface2};font-size:14px;font-weight:700;display:flex;align-items:center;justify-content:center}
  .define{padding:7px 14px;border-radius:16px;background:${C.surface2};font-size:13px;font-weight:700;color:${C.accent}}
  .pbar{height:8px;border-radius:4px;background:${C.surface2};margin-top:14px;overflow:hidden}
  .pfill{height:100%;border-radius:4px;background:${C.sage};transform-origin:left;animation:grow .6s cubic-bezier(.16,1,.3,1)}
  @keyframes grow{from{transform:scaleX(0)}to{transform:none}}
  .hl{position:absolute;inset:-7px;z-index:2;pointer-events:none}
  .hlsvg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
  .hlrect{x:2px;y:2px;width:calc(100% - 4px);height:calc(100% - 4px);rx:25px;fill:none;stroke:var(--c);stroke-width:3.5px;
    stroke-linecap:round;stroke-dasharray:1;animation:hldraw .34s cubic-bezier(.55,0,.25,1)}
  @keyframes hldraw{from{stroke-dashoffset:1;opacity:0}4%{opacity:1}to{stroke-dashoffset:0;opacity:1}}
  .hlglow{position:absolute;inset:2px;border-radius:25px;box-shadow:0 0 0 0 var(--c);opacity:0;animation:hlglow .6s ease-out}
  @keyframes hlglow{0%{opacity:.55;box-shadow:0 0 0 0 var(--c)}100%{opacity:0;box-shadow:0 0 0 14px var(--c)}}

  .swap{animation:swap .12s ease-out}
  @keyframes swap{from{opacity:0;transform:translateX(30px)}to{opacity:1;transform:none}}
  .sc .top{display:flex;gap:14px;align-items:flex-start;margin-bottom:6px}
  .x{width:36px;height:36px;border-radius:18px;background:${C.surface2};display:flex;align-items:center;justify-content:center;font-size:16px;flex:none}
  .st{font-size:22px;font-weight:700}
  .sd{font-size:13px;color:${C.text2};margin-top:3px;line-height:1.35}
  .lab{font-size:13px;font-weight:600}
  .ta{min-height:140px;border:1.5px solid ${C.lineStrong};border-radius:16px;background:${C.surface};padding:16px;font-size:16px;line-height:1.45}
  .caret{display:inline-block;width:2px;height:19px;background:${C.accent};vertical-align:-3px;margin-left:1px}
  .hint{font-size:12px;color:${C.text3};line-height:1.4}
  .cta{width:100%;min-height:54px;border-radius:27px;background:${C.ctaBg};color:${C.ctaFg};font-size:16px;font-weight:700;display:flex;align-items:center;justify-content:center}
  .quota{text-align:center;font-size:14px;color:${C.text2}}
  .rcard{display:block;background:${C.surface};border-radius:14px;padding:13px 14px}
  .rrow{display:flex;gap:11px;align-items:flex-start}
  .check{width:20px;height:20px;border-radius:5px;background:${C.accent};color:${C.bg};font-size:13px;font-weight:800;display:flex;align-items:center;justify-content:center;flex:none;margin-top:2px}
  .said{font-size:11.5px;color:${C.text3}}
  .fname{font-size:15px;font-weight:600;line-height:1.25;margin-top:2px}
  .rk{font-size:14px;font-weight:700;white-space:nowrap;padding-top:14px}
  .grams{margin:9px 0 0 31px;display:inline-block;padding:6px 12px;border-radius:10px;border:1.5px solid ${C.line};font-size:14px;color:${C.text2}}
  .grams span{color:${C.text};font-weight:700}
  .tap{position:absolute;width:24%;aspect-ratio:1;margin:-12% 0 0 -12%;border-radius:50%;background:${C.accent};animation:tap .4s ease-out}
  @keyframes tap{0%{opacity:0;transform:scale(.15)}30%{opacity:.6;transform:scale(.75)}100%{opacity:0;transform:scale(1.6)}}

  .pack{position:absolute;left:250px;top:720px;width:580px;height:560px;border-radius:44px;background:#E9D9B5;--tilt:-4deg}
  .packtop{position:absolute;left:0;right:0;top:0;height:120px;border-radius:44px 44px 0 0;background:${C.accent}}
  .label{position:absolute;left:90px;right:90px;top:220px;height:260px;border-radius:24px;background:${PAPER};display:flex;align-items:center;justify-content:center}
  .bars{width:300px;height:auto}
  .frame{position:absolute;left:50px;right:50px;top:180px;height:340px;animation:frame .22s cubic-bezier(.16,1,.3,1)}
  @keyframes frame{from{opacity:0;transform:scale(1.4)}to{opacity:1;transform:none}}
  .frame i{position:absolute;width:90px;height:90px;border:12px solid ${INK}}
  .c1{left:0;top:0;border-right:0 !important;border-bottom:0 !important;border-radius:28px 0 0 0}
  .c2{right:0;top:0;border-left:0 !important;border-bottom:0 !important;border-radius:0 28px 0 0}
  .c3{left:0;bottom:0;border-right:0 !important;border-top:0 !important;border-radius:0 0 0 28px}
  .c4{right:0;bottom:0;border-left:0 !important;border-top:0 !important;border-radius:0 0 28px 0}
  .laser{position:absolute;left:30px;right:30px;height:8px;border-radius:4px;background:${FLAME};animation:laser .65s ease-in-out}
  @keyframes laser{0%{top:30px;opacity:0}10%{opacity:1}50%{top:300px}90%{opacity:1}100%{top:30px;opacity:0}}
  .ok{position:absolute;inset:-6px;border-radius:30px;border:12px solid ${C.sage};animation:okf .1s ease-out}
  @keyframes okf{from{opacity:0}to{opacity:1}}
  .okdot{position:absolute;right:-50px;top:-50px;width:150px;height:150px;border-radius:50%;background:${C.sage};color:${INK};font-size:84px;font-weight:800;display:flex;align-items:center;justify-content:center}
  .scanbtn{position:absolute;left:0;right:0;margin:0 auto;width:fit-content;top:1360px;padding:24px 52px;border-radius:999px;background:${INK};color:${C.accent};font-size:58px;font-weight:800;--tilt:3deg}

  .oks{position:absolute;left:60px;right:60px;top:800px;display:flex;justify-content:center;gap:80px}
  .okcol{display:flex;flex-direction:column;align-items:center;gap:34px}
  .okbig{position:relative;width:250px;height:250px;border-radius:50%;display:flex;align-items:center;justify-content:center}
  .okbig svg{width:150px;height:150px;position:relative}
  .oklab{font-size:72px;font-weight:800;color:${INK}}

  .choices{position:absolute;left:0;right:0;top:760px;display:flex;justify-content:center;gap:60px}
  .choice{width:240px;height:240px;border-radius:62px;display:flex;align-items:center;justify-content:center;font-size:160px;font-weight:800}
  .brand{position:absolute;left:0;right:0;top:1170px;margin:0 auto;width:fit-content;display:flex;align-items:center;gap:22px}
  .mark{width:130px;height:auto}
  .draw{stroke-dasharray:1;animation:draw .42s cubic-bezier(.6,0,.2,1)}
  @keyframes draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
  .wordmark{font-size:96px;font-weight:800;letter-spacing:-.045em;line-height:1}

  .burst{position:absolute;left:50%;top:50%;width:0;height:0}
  .burst i{position:absolute;left:-9px;top:-9px;width:18px;height:18px;border-radius:50%;background:currentColor;
    animation:burst .5s cubic-bezier(.1,.7,.3,1);animation-delay:var(--d)}
  @keyframes burst{0%{opacity:0;transform:rotate(var(--a)) translateX(60px) scale(1.2)}
    4%{opacity:1;transform:rotate(var(--a)) translateX(70px) scale(1.2)}
    to{opacity:0;transform:rotate(var(--a)) translateX(320px) scale(.15)}}
  .grain{position:absolute;inset:0;width:100%;height:100%;opacity:.07;mix-blend-mode:overlay;pointer-events:none}
  `
}

function videoHtml() {
  SFX.length = 0
  SHAKES.length = 0
  const scenes = [hookScene(), homeScene(), mealScene(), scanScene(), freeScene(), askScene()]
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"/>${FONT}<style>${css()}</style></head><body>
<div id="world">${scenes.join('\n')}</div>
<svg class="grain" aria-hidden="true"><filter id="g"><feTurbulence id="turb" type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="1"/>
  <feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#g)"/></svg>
<script>
  const animations = document.getAnimations()
  const typers = [...document.querySelectorAll('[data-type]')].map((el) => ({ el, ...JSON.parse(el.dataset.type) }))
  const cams = [...document.querySelectorAll('[data-cam]')].map((el) => ({ el, keys: JSON.parse(el.dataset.cam) }))
  const SHAKES = ${JSON.stringify(SHAKES)}
  const world = document.getElementById('world')
  const turb = document.getElementById('turb')
  const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2)
  window.__seek = (seconds) => {
    for (const animation of animations) animation.currentTime = seconds * 1000
    for (const t of typers) {
      const p = Math.min(1, Math.max(0, (seconds - t.start) / t.duration))
      t.el.textContent = t.text.slice(0, Math.round(t.text.length * p))
      if (p < 1 && seconds >= t.start - 0.3) {
        const caret = document.createElement('span'); caret.className = 'caret'; t.el.append(caret)
      }
    }
    for (const c of cams) {
      let from = { s: 1, x: 0, y: 0 }, state = { ...from }
      for (const k of c.keys) {
        if (seconds < k.t) break
        from = state
        const p = ease(Math.min(1, (seconds - k.t) / k.d))
        state = { s: from.s + (k.s - from.s) * p, x: from.x + (k.x - from.x) * p, y: from.y + (k.y - from.y) * p }
      }
      c.el.style.transform = 'translate(' + state.x + 'px,' + state.y + 'px) scale(' + state.s + ')'
    }
    // Caméra à l'épaule : dérive lente + secousses sur les impacts.
    let x = 4 * Math.sin(seconds * 1.3) + 2.5 * Math.sin(seconds * 3.1 + 1)
    let y = 3.5 * Math.sin(seconds * 1.1 + 2) + 2 * Math.sin(seconds * 2.7)
    let r = 0.22 * Math.sin(seconds * 0.9 + 0.5)
    for (const s of SHAKES) {
      const dt = seconds - s.t
      if (dt < 0 || dt > 0.5) continue
      const e = Math.exp(-dt * 11) * s.a
      x += e * Math.sin(dt * 70); y += e * Math.cos(dt * 61); r += e * 0.05 * Math.sin(dt * 47)
    }
    world.style.transform = 'translate(' + x + 'px,' + y + 'px) rotate(' + r + 'deg) scale(1.035)'
    turb.setAttribute('seed', String(Math.floor(seconds * 24)))
  }
</script></body></html>`
}

async function openPage(browser) {
  const page = await browser.newPage({ deviceScaleFactor: 1, viewport: { width: W, height: H } })
  await page.setContent(videoHtml(), { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  return page
}

async function renderVideo(browser) {
  const voice = existsSync(VOICE_FILE)
  console.log(voice ? 'voix off : ' + path.relative(ROOT, VOICE_FILE) : 'sans voix off')
  const page = await openPage(browser)
  const ffmpeg = spawn(
    process.env.FFMPEG ?? 'ffmpeg',
    ['-y', '-loglevel', 'error',
      '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
      '-i', SFX_FILE, ...(voice ? ['-i', VOICE_FILE] : []),
      ...(voice
        ? ['-filter_complex', '[1:a]volume=0.8[f];[2:a]volume=2.1[v];[f][v]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.8:level=false[a]', '-map', '0:v', '-map', '[a]']
        : ['-map', '0:v', '-map', '1:a']),
      '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
      '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '18',
      '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', VIDEO_FILE],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  )
  const frameCount = Math.round(T.end * FPS)
  for (let frame = 0; frame < frameCount; frame += 1) {
    await page.evaluate((seconds) => window.__seek(seconds), frame / FPS)
    const jpeg = await page.screenshot({ type: 'jpeg', quality: 95 })
    if (!ffmpeg.stdin.write(jpeg)) await once(ffmpeg.stdin, 'drain')
    if (frame % 240 === 0) console.log(`frame ${frame}/${frameCount}`)
  }
  ffmpeg.stdin.end()
  const [code] = await once(ffmpeg, 'close')
  await page.close()
  if (code !== 0) throw new Error(`ffmpeg exited with code ${code}`)
  console.log('wrote', path.relative(ROOT, VIDEO_FILE))
}

async function renderStills(browser, times, dir) {
  const page = await openPage(browser)
  for (const seconds of times) {
    await page.evaluate((value) => window.__seek(value), seconds)
    await page.screenshot({ path: path.join(dir, `_still-deux-applis-${seconds.toFixed(2)}.png`), type: 'png' })
  }
  await page.close()
}

async function main() {
  const stills = process.argv.find((arg) => arg.startsWith('--frames='))?.slice(9).split(',').map(Number)
  const stillDir = process.argv.find((arg) => arg.startsWith('--out='))?.slice(6) ?? OUT
  await mkdir(OUT, { recursive: true })
  const browser = await chromium.launch()
  try {
    if (stills) {
      await renderStills(browser, stills, stillDir)
    } else {
      videoHtml() // remplit SFX
      await writeFile(SFX_FILE, synthesizeSfx({ duration: T.end, events: SFX }))
      console.log(`${SFX.length} bruitages → ${path.relative(ROOT, SFX_FILE)}`)
      await renderVideo(browser)
    }
  } finally {
    await browser.close()
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
