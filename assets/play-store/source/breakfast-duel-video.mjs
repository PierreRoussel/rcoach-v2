/**
 * Short « Petit-déj : granola ou croissant ? » — 1080 × 1920, 24 s, 60 i/s, musique maison.
 * Recette virale du duel d'assiettes (question → l'appli donne la réponse), chiffres vérifiés.
 *
 * Usage :
 *   node assets/play-store/source/breakfast-duel-video.mjs                 # MP4
 *   node assets/play-store/source/breakfast-duel-video.mjs --frames=1,9,13 # images fixes (PNG)
 * Sortie : assets/play-store/video/rcoach-petit-dej-1080x1920.mp4
 *
 * Sources des valeurs (table Ciqual de l'Anses, pour 100 g) — totaux recalculés ci-dessous :
 *   32108 Muesli croustillant aux fruits, non enrichi : 442 kcal, 8,69 g protéines
 *   19644 Fromage blanc, nature, 0 % MG : 48,4 kcal, 7,34 g
 *   13005 Banane, chair sans peau, crue : 87,6 kcal, 1,06 g
 *   31008 Miel : 331 kcal, 0,65 g
 *   7620  Croissant pur beurre, artisanal : 420 kcal, 6,61 g
 *   18071 Café expresso, sans sucres ajoutés : 6,54 kcal, 0,25 g
 *   32140 Flocons d'avoine : 369 kcal, 10,6 g
 * Repère protéines par repas (≈ 25–30 g) : Leidy et al., Am J Clin Nutr 2015;101:1320S.
 * Bilan calorique plutôt qu'aliment « qui fait sécher » : Gardner et al., JAMA 2018 (DIETFITS).
 */
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { BEAT, synthesizeMusic } from './promo-music.mjs'
import { ARC_SVG, BACKDROPS, C, FONT, ROOT } from './store-screens.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const OUT = path.resolve(__dirname, '../video')
const MUSIC_FILE = path.join(OUT, 'rcoach-petit-dej-music.wav')
const VIDEO_FILE = path.join(OUT, 'rcoach-petit-dej-1080x1920.mp4')
/** Voix off (optionnelle) générée par `petit-dej-voix/tts.ps1`, déjà calée sur le montage. */
const VOICE_FILE = path.join(OUT, 'rcoach-petit-dej-voix.wav')
const FPS = 60
const W = 1080
const H = 1920

/* ---------- Données (Ciqual, pour 100 g) ---------- */

const CIQUAL = {
  granola: { name: 'Muesli croustillant aux fruits', kcal: 442, prot: 8.69 },
  fromageBlanc: { name: 'Fromage blanc, nature, 0 % MG', kcal: 48.4, prot: 7.34 },
  banane: { name: 'Banane, chair sans peau, crue', kcal: 87.6, prot: 1.06 },
  miel: { name: 'Miel', kcal: 331, prot: 0.65 },
  croissant: { name: 'Croissant pur beurre, artisanal', kcal: 420, prot: 6.61 },
  expresso: { name: 'Café expresso, sans sucres ajoutés', kcal: 6.54, prot: 0.25 },
  avoine: { name: "Flocons d'avoine", kcal: 369, prot: 10.6 },
}

const item = (key, grams, said, label) => {
  const food = CIQUAL[key]
  return { ...food, grams, said, label, kcalTotal: (food.kcal * grams) / 100, protTotal: (food.prot * grams) / 100 }
}

const BOWL = [
  item('granola', 60, 'bol de granola 60 g', 'Granola'),
  item('fromageBlanc', 150, 'fromage blanc 0 % 150 g', 'Fromage blanc 0 %'),
  item('banane', 120, 'une banane', 'Banane'),
  item('miel', 15, 'une cuillère de miel', 'Miel'),
]
const BAKERY = [
  item('croissant', 55, 'un croissant', 'Croissant pur beurre'),
  item('expresso', 40, 'un expresso', 'Expresso'),
]
const OPTIMIZED = [
  item('avoine', 40, '', "Flocons d'avoine"),
  item('fromageBlanc', 300, '', 'Fromage blanc 0 %'),
  item('banane', 120, '', 'Banane'),
]

const sum = (list, key) => list.reduce((total, entry) => total + entry[key], 0)
const TOTAL = {
  bowl: { kcal: Math.round(sum(BOWL, 'kcalTotal')), prot: sum(BOWL, 'protTotal') },
  bakery: { kcal: Math.round(sum(BAKERY, 'kcalTotal')), prot: sum(BAKERY, 'protTotal') },
  optimized: { kcal: Math.round(sum(OPTIMIZED, 'kcalTotal')), prot: sum(OPTIMIZED, 'protTotal') },
}
const fr = (value, decimals = 0) =>
  value.toLocaleString('fr-FR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).replace(/\u202f/g, ' ')

/* ---------- Montage (multiples d'une mesure : 2 s à 120 BPM) ---------- */

const T = { hook: 0, build: 2, app: 6, appB: 10, reveal: 12, protein: 14, bonus: 20, outro: 26, end: 32 }
const SNAP = 'cubic-bezier(.16,1,.3,1)'
const SPRING = 'cubic-bezier(.3,1.75,.45,1)'
const CREAM = BACKDROPS.cream
const GOLD = BACKDROPS.gold
const DARK = BACKDROPS.dark
const at = (seconds) => `animation-delay:${seconds.toFixed(2)}s`

/** Monogramme (C jauge + R) — même géométrie que `assets/brand/icon/` et `promo-video.mjs`. */
function brandMark({ track, gauge, r, drawAt }) {
  const stroke = (d, color, width, extra = '') =>
    `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`
  const draw = (delay) => `pathLength="1" class="draw" style="animation-delay:${(drawAt + delay).toFixed(2)}s"`
  return `<svg class="mark" viewBox="22 30 64 48" aria-hidden="true">
    ${stroke('M68.14,39.86 A20,20 0 1,0 68.14,68.14', track, 5.5, 'stroke-opacity=".22"')}
    ${stroke('M68.14,39.86 A20,20 0 1,0 44,71.32', gauge, 5.5, draw(0))}
    ${stroke('M45.7,45.1 H56.45 A5,5 0 0,1 56.45,55.1 H51.7', r, 3, draw(0.22))}
    ${stroke('M58,55.2 L62.4,62.9', r, 3, draw(0.36))}
  </svg>`
}

function kinetic(title, { start, accent, stagger = 0.05 }) {
  let index = 0
  return title
    .split('\n')
    .map((rawLine) => {
      const highlighted = rawLine.startsWith('*')
      const words = rawLine.replaceAll('*', '').split(' ')
      const html = words
        .map((word) => `<span class="w"><span style="${at(start + index++ * stagger)}">${word}</span></span>`)
        .join(' ')
      return `<div${highlighted ? ` style="color:${accent}"` : ''}>${html}</div>`
    })
    .join('')
}

function burst(color, delay) {
  const dots = Array.from({ length: 10 }, (_, i) => `<i style="--a:${i * 36 + 8}deg"></i>`).join('')
  return `<div class="burst" style="color:${color};--d:${delay.toFixed(2)}s">${dots}</div>`
}

const counter = (from, to, decimals, suffix, start, duration = 0.6) =>
  `data-count='${JSON.stringify({ from, to, decimals, prefix: '', suffix, start, duration })}'`

/* ---------- Illustrations (aplats, sans dégradé ni ombre) ---------- */

/** Bol vu de trois quarts. `drops` : instant d'arrivée de chaque couche (null = déjà là). */
function bowlSvg({ id, drops, oats = false }) {
  const drop = (time) => (time == null ? '' : `class="drop" style="${at(time)}"`)
  const granola = Array.from({ length: 22 }, (_, i) => {
    const x = 70 + ((i * 53) % 150)
    const y = 128 + ((i * 29) % 44)
    const colors = ['#B07A3B', '#8C5B12', '#C9954F', '#9E6A2C']
    return `<rect x="${x}" y="${y}" width="${16 + (i % 3) * 5}" height="${13 + (i % 2) * 5}" rx="6" fill="${colors[i % 4]}" transform="rotate(${(i * 37) % 60 - 30} ${x} ${y})"/>`
  }).join('')
  const flakes = Array.from({ length: 20 }, (_, i) => {
    const x = 72 + ((i * 47) % 150)
    const y = 130 + ((i * 31) % 42)
    return `<ellipse cx="${x}" cy="${y}" rx="13" ry="8" fill="${i % 2 ? '#E6D3A8' : '#D9C190'}" transform="rotate(${(i * 41) % 70 - 35} ${x} ${y})"/>`
  }).join('')
  const slices = [
    [250, 135], [290, 150], [258, 170], [300, 128], [325, 160],
  ]
    .map(([x, y]) => `<g><circle cx="${x}" cy="${y}" r="19" fill="#F6E7AE"/><circle cx="${x}" cy="${y}" r="12" fill="#EBD58A"/>
      <circle cx="${x - 3}" cy="${y - 2}" r="1.8" fill="#8C6A2A"/><circle cx="${x + 3}" cy="${y + 2}" r="1.8" fill="#8C6A2A"/><circle cx="${x + 2}" cy="${y - 4}" r="1.8" fill="#8C6A2A"/></g>`)
    .join('')
  return `<svg viewBox="0 0 400 330" class="food" aria-hidden="true">
    <defs><clipPath id="in-${id}"><ellipse cx="200" cy="150" rx="166" ry="36"/></clipPath></defs>
    <path d="M18 150 Q 26 312 200 318 Q 374 312 382 150 Z" fill="${C.bg}"/>
    <ellipse cx="200" cy="150" rx="182" ry="44" fill="${C.surface2}"/>
    <ellipse cx="200" cy="150" rx="166" ry="36" fill="#2A303B"/>
    <g clip-path="url(#in-${id})">
      <g ${drop(drops[1])}><ellipse cx="200" cy="154" rx="168" ry="40" fill="#FBF8F1"/></g>
      <g ${drop(drops[0])}>${oats ? flakes : granola}</g>
      <g ${drop(drops[2])}>${slices}</g>
      ${drops.length > 3 ? `<g ${drop(drops[3])}><path d="M70 140 C 110 120, 130 175, 170 150 S 230 125, 260 158 S 320 140, 340 150" fill="none" stroke="#D89A2B" stroke-width="7" stroke-linecap="round"/></g>` : ''}
    </g>
  </svg>`
}

function bakerySvg({ drops }) {
  const drop = (time) => (time == null ? '' : `class="drop" style="${at(time)}"`)
  const lobe = (cx, cy, rx, ry, rot, fill) =>
    `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" transform="rotate(${rot} ${cx} ${cy})" fill="${fill}" stroke="#9C6428" stroke-width="4"/>`
  return `<svg viewBox="0 0 400 330" class="food" aria-hidden="true">
    <ellipse cx="190" cy="238" rx="178" ry="52" fill="#FFFEFB" stroke="#DCD2BC" stroke-width="4"/>
    <ellipse cx="190" cy="238" rx="132" ry="34" fill="none" stroke="#EBE3D2" stroke-width="4"/>
    <g ${drop(drops[0])}>
      ${lobe(70, 214, 34, 21, -38, '#C3863A')}${lobe(300, 214, 34, 21, 38, '#C3863A')}
      ${lobe(118, 196, 48, 38, -22, '#D39A4A')}${lobe(252, 196, 48, 38, 22, '#D39A4A')}
      ${lobe(185, 186, 64, 52, 0, '#C98D40')}
      <ellipse cx="172" cy="164" rx="26" ry="9" fill="#E7B66C"/>
    </g>
    <g ${drop(drops[1])}>
      <ellipse cx="338" cy="286" rx="54" ry="14" fill="#FFFEFB" stroke="#DCD2BC" stroke-width="4"/>
      <path d="M298 236 L378 236 L370 276 Q338 290 306 276 Z" fill="#FFFEFB" stroke="#DCD2BC" stroke-width="4"/>
      <path d="M376 246 q 22 2 18 18 q -4 12 -24 10" fill="none" stroke="#DCD2BC" stroke-width="6"/>
      <ellipse cx="338" cy="237" rx="38" ry="9" fill="#4A2C1A"/>
    </g>
  </svg>`
}

/* ---------- Écran RCoach (390 × 844, rendu en direct dans le téléphone) ---------- */

function reviewCards(list, start) {
  return list
    .map(
      (entry, index) => `<div class="rcard pop" style="${at(start + index * 0.22)}">
        <div class="rrow"><span class="check">✓</span>
          <div style="flex:1;min-width:0"><div class="said">« ${entry.said} »</div><div class="fname">${entry.name}</div></div>
          <div class="rk">${fr(Math.round(entry.kcalTotal))} kcal</div></div>
        <div class="grams"><span>${fr(entry.grams)}</span> g</div>
      </div>`,
    )
    .join('')
}

function appScreens() {
  const sentence = BOWL.map((entry) => entry.said).join(', ')
  return `
  <div class="app">
    <div class="sc">
      <div class="top"><span class="x">✕</span><div><div class="st">Décrire mon repas</div><div class="sd">Écris ou dicte ton repas en une phrase.</div></div></div>
      <div class="lab">Ton repas</div>
      <div class="ta"><span data-type='${JSON.stringify({ text: sentence.charAt(0).toUpperCase() + sentence.slice(1), start: T.app + 0.5, duration: 1.3 })}'></span></div>
      <div class="hint">Ton texte est envoyé à un service d’IA tiers pour analyse. Il n’est pas conservé.</div>
      <div class="cta" data-tap style="margin-top:22px">Analyser</div>
    </div>
    <div class="sc swap" style="${at(T.app + 2.1)}">
      <div class="top"><span class="x">✕</span><div><div class="st">Vérifie ton repas</div><div class="sd">Ajuste les aliments et les quantités avant de les ajouter.</div></div></div>
      ${reviewCards(BOWL, T.app + 2.3)}
      <div class="cta pop" style="${at(T.app + 3.3)}">Ajouter (4 aliments · ${fr(TOTAL.bowl.kcal)} kcal)</div>
    </div>
    <div class="sc swap" style="${at(T.appB)}">
      <div class="top"><span class="x">✕</span><div><div class="st">Vérifie ton repas</div><div class="sd">Ajuste les aliments et les quantités avant de les ajouter.</div></div></div>
      ${reviewCards(BAKERY, T.appB + 0.15)}
      <div class="cta pop" style="${at(T.appB + 0.7)}">Ajouter (2 aliments · ${fr(TOTAL.bakery.kcal)} kcal)</div>
    </div>
  </div>`
}

/* ---------- Scènes ---------- */

/** Deux petits-déj côte à côte. Peu de texte : un nom court sous chaque plat, les kcal au-dessus. */
function foodPair({ bowlDrops, bakeryDrops, pillStart, nameAt, reveal }) {
  const pill = (side, total, accent) => {
    const value = reveal
      ? `<b ${counter(0, total, 0, ' kcal', reveal + (side === 'r' ? 0.15 : 0))}>${fr(total)} kcal</b>`
      : '<b>??? kcal</b>'
    return `<div class="kpill pop${reveal ? ' big' : ''}" style="background:${accent ? '#1A1B1F' : '#FFFEFB'};color:${accent ? C.accent : '#1A1B1F'};${at(pillStart)}">${value}</div>`
  }
  const name = (label) => `<div class="name pop" style="${at(nameAt)}">${label}</div>`
  return `<div class="pair">
    <div class="side">${pill('l', TOTAL.bowl.kcal, Boolean(reveal))}${bowlSvg({ id: reveal ? 'r' : 'h', drops: bowlDrops })}${name('Bol granola')}</div>
    <div class="side">${pill('r', TOTAL.bakery.kcal, false)}${bakerySvg({ drops: bakeryDrops })}${name('Croissant')}</div>
  </div>`
}

function hookScene() {
  // Le bol se remplit couche par couche (un temps chacune), puis le croissant et l'expresso.
  const bowlDrops = [T.build + 0.1, T.build + 0.1 + BEAT, T.build + 0.1 + 2 * BEAT, T.build + 0.1 + 3 * BEAT]
  const bakeryDrops = [T.build + 2.1, T.build + 2.1 + BEAT]
  return `<section class="scene" style="background:${CREAM.bg};color:${CREAM.text};animation:none">
    <div class="stage" style="${at(T.app - 0.3)}">
      <div class="copy"><div class="title">${kinetic('Lequel a le plus\n*de calories ?*', { start: 0, accent: CREAM.hi, stagger: 0.04 })}</div></div>
      ${foodPair({ bowlDrops, bakeryDrops, pillStart: 0.25, nameAt: T.build + 1.2, reveal: null })}
      <div class="bet pop" style="background:#1A1B1F;color:${C.accent};${at(T.build + 2.8)}">Fais ton pari 👇</div>
    </div>
  </section>`
}

function appScene() {
  return `<div class="flash" style="background:${C.accent};--ox:50%;--oy:100%;${at(T.app)}"></div>
  <section class="scene" style="background:${DARK.bg};color:${DARK.text};--ox:50%;--oy:100%;${at(T.app + 0.07)}">
    <div class="stage" style="${at(T.reveal - 0.3)}">
      <div class="beat" data-beat="0.05">${ARC_SVG(DARK.arc).replace('class="arc"', `class="arc" style="${at(T.app)}"`)}</div>
      <div class="copy" style="top:110px"><div class="title" style="font-size:72px">${kinetic('Une phrase,\n*RCoach calcule*', { start: T.app + 0.2, accent: DARK.hi })}</div></div>
      <div class="phone pop-up" style="${at(T.app + 0.15)}"><div class="bezel"><div class="screen">${appScreens()}
        <div class="tap" style="left:50%;top:41%;${at(T.app + 1.85)}"></div></div></div></div>
    </div>
  </section>`
}

function revealScene() {
  return `<div class="flash" style="background:#1A1B1F;--ox:50%;--oy:0%;${at(T.reveal)}"></div>
  <section class="scene" style="background:${CREAM.bg};color:${CREAM.text};--ox:50%;--oy:0%;${at(T.reveal + 0.07)}">
    <div class="stage" style="${at(T.protein - 0.3)}">
      <div class="copy"><div class="title">${kinetic('*Plus du double !*', { start: T.reveal + 0.9, accent: CREAM.hi })}</div></div>
      ${foodPair({ bowlDrops: [null, null, null, null], bakeryDrops: [null, null], pillStart: T.reveal + 0.1, nameAt: T.reveal + 0.1, reveal: T.reveal + 0.2 })}
    </div>
  </section>`
}

function proteinScene() {
  const max = 32
  const bar = (label, value, start, strong) => `<div class="pbar">
      <div class="plab"><span>${label}</span><b ${counter(0, value, 1, ' g', start, 0.7)}>${fr(value, 1)} g</b></div>
      <div class="track"><div class="fill grow" style="width:${((value / max) * 100).toFixed(1)}%;background:${strong ? C.accent : C.text3};${at(start)}"></div>
        <div class="band pop" style="left:${((25 / max) * 100).toFixed(1)}%;width:${((5 / max) * 100).toFixed(1)}%;${at(T.protein + 2.2)}"></div></div>
    </div>`
  return `<div class="flash" style="background:${C.accent};--ox:0%;--oy:50%;${at(T.protein)}"></div>
  <section class="scene" style="background:${DARK.bg};color:${DARK.text};--ox:0%;--oy:50%;${at(T.protein + 0.07)}">
    <div class="stage" style="${at(T.bonus - 0.3)}">
      <div class="copy"><div class="title">${kinetic('Mais en\n*protéines…*', { start: T.protein + 0.15, accent: DARK.hi })}</div></div>
      <div class="bars">
        ${bar('Bol', TOTAL.bowl.prot, T.protein + 0.8, true)}
        ${bar('Croissant', TOTAL.bakery.prot, T.protein + 1.2, false)}
        <div class="verdict pop" style="background:${C.sage};color:${C.bg};${at(T.protein + 2.2)}">Objectif : 25–30 g</div>
      </div>
    </div>
  </section>`
}

function bonusScene() {
  const drops = [T.bonus + 0.5, T.bonus + 0.5 + BEAT, T.bonus + 0.5 + 2 * BEAT]
  return `<div class="flash" style="background:#1A1B1F;--ox:100%;--oy:50%;${at(T.bonus)}"></div>
  <section class="scene" style="background:${GOLD.bg};color:${GOLD.text};--ox:100%;--oy:50%;${at(T.bonus + 0.07)}">
    <div class="stage" style="${at(T.outro - 0.3)}">
      <div class="copy"><div class="title">${kinetic('La version\n*rassasiante*', { start: T.bonus + 0.15, accent: GOLD.hi })}</div></div>
      <div class="solo">${bowlSvg({ id: 'o', drops, oats: true })}</div>
      <div class="oline pop" style="${at(T.bonus + 1.2)}">Avoine · fromage blanc · banane</div>
      <div class="chips2">
        <div class="chip pop" style="--tilt:-3deg;background:#1A1B1F;color:${C.accent};${at(T.bonus + 2.2)}">${burst('#1A1B1F', T.bonus + 2.2)}
          <b ${counter(0, TOTAL.optimized.kcal, 0, ' kcal', T.bonus + 2.2)}>${fr(TOTAL.optimized.kcal)} kcal</b></div>
        <div class="chip pop" style="--tilt:3deg;background:#FFFEFB;color:#1A1B1F;${at(T.bonus + 2.7)}">${burst('#FFFEFB', T.bonus + 2.7)}
          <b ${counter(0, TOTAL.optimized.prot, 1, ' g', T.bonus + 2.7)}>${fr(TOTAL.optimized.prot, 1)} g</b><span>protéines</span></div>
      </div>
    </div>
  </section>`
}

function outroScene() {
  return `<div class="flash" style="background:${C.accent};--ox:50%;--oy:50%;${at(T.outro)}"></div>
  <section class="scene" style="background:${DARK.bg};color:${DARK.text};--ox:50%;--oy:50%;${at(T.outro + 0.07)}">
    <div class="center">
      <div class="title">${kinetic('Ce qui compte :\n*ta journée entière*', { start: T.outro + 0.12, accent: DARK.hi })}</div>
      <div class="ask pop" style="background:${C.accent};color:${C.bg};${at(T.outro + 2.7)}">Et toi : bol ou croissant ?</div>
      <div class="brand">${brandMark({ track: C.text, gauge: C.accent, r: C.text, drawAt: T.outro + 3.3 })}<div class="wordmark">rcoach</div></div>
    </div>
  </section>`
}

/* ---------- Page ---------- */

const PHONE = { w: 760, left: 160, top: 320, tilt: -2 }
const PHONE_H = Math.round((PHONE.w - 28) * (844 / 390) + 28)
const SCALE = (PHONE.w - 28) / 390

function css() {
  return `
  *{box-sizing:border-box;margin:0}
  body{width:${W}px;height:${H}px;overflow:hidden;position:relative;background:${CREAM.bg};
    font-family:'Hanken Grotesk',system-ui,sans-serif;font-variant-numeric:tabular-nums}
  *,*::before,*::after{animation-play-state:paused !important;animation-fill-mode:both !important}
  .flash,.scene{position:absolute;inset:0;overflow:hidden;animation:wipe .46s cubic-bezier(.7,0,.2,1)}
  @keyframes wipe{from{clip-path:circle(0% at var(--ox,50%) var(--oy,100%))}to{clip-path:circle(150% at var(--ox,50%) var(--oy,100%))}}
  .stage{position:absolute;inset:0;animation:exit .3s cubic-bezier(.6,0,.9,.4)}
  @keyframes exit{to{transform:scale(.92) translateY(-40px);opacity:0}}
  .copy{position:absolute;left:60px;right:60px;top:170px;text-align:center}
  .title{font-size:96px;font-weight:800;line-height:1.04;letter-spacing:-.035em}
  .w{display:inline-block;overflow:hidden;vertical-align:top;padding:.08em .02em .16em;margin:-.08em -.02em -.16em}
  .w > span{display:inline-block;animation:word .45s ${SNAP}}
  @keyframes word{from{transform:translateY(118%) rotate(7deg)}to{transform:none}}
  .pop{animation:pop .45s ${SPRING}}
  @keyframes pop{from{opacity:0;transform:scale(.2) rotate(-12deg)}to{opacity:1;transform:rotate(var(--tilt,0deg))}}
  .bet{display:inline-block;margin-top:28px;padding:16px 34px;border-radius:999px;font-size:40px;font-weight:800}

  .kpill.big{font-size:62px;padding:20px 38px}
  .name{margin-top:22px;font-size:44px;font-weight:800;color:#1A1B1F}
  .bet{position:absolute;left:0;right:0;top:1290px;margin:0 auto;width:fit-content}
  .oline{position:absolute;left:60px;right:60px;top:970px;text-align:center;font-size:44px;font-weight:700;color:#3A2F17}
  .title.one{font-size:110px}
  .pair{position:absolute;left:30px;right:30px;top:560px;display:grid;grid-template-columns:1fr 1fr;gap:20px}
  .side{display:flex;flex-direction:column;align-items:center}
  .kpill{padding:16px 30px;border-radius:999px;font-size:46px;font-weight:800;border:4px solid #1A1B1F;white-space:nowrap}
  .food{width:100%;height:auto;margin-top:14px;overflow:visible}
  .drop{transform-box:fill-box;transform-origin:center;animation:drop .55s cubic-bezier(.3,1.5,.5,1)}
  @keyframes drop{from{transform:translateY(-420px);opacity:0}30%{opacity:1}to{transform:none;opacity:1}}
  .ings{margin-top:24px;display:flex;flex-direction:column;align-items:center;gap:12px}
  .ing{font-size:36px;font-weight:600;color:#4C4942;white-space:nowrap}
  .ing b{color:#1A1B1F;font-weight:800}
  .src{position:absolute;left:60px;right:60px;top:1450px;text-align:center;font-size:30px;font-weight:600;opacity:.8}

  .beat{position:absolute;left:540px;top:1150px;width:0;height:0}
  .arc{position:absolute;left:-850px;top:-850px;width:1700px;height:1700px;opacity:.12;animation:spin 6s linear}
  @keyframes spin{from{transform:rotate(-70deg)}to{transform:rotate(60deg)}}
  .phone{position:absolute;left:${PHONE.left}px;top:${PHONE.top}px;width:${PHONE.w}px;height:${PHONE_H}px;--tilt:${PHONE.tilt}deg}
  .pop-up{animation:up .7s cubic-bezier(.2,.8,.3,1)}
  @keyframes up{from{transform:translateY(900px) rotate(10deg)}to{transform:rotate(var(--tilt))}}
  .bezel{width:100%;height:100%;border-radius:60px;padding:14px;background:#0F1319}
  .screen{position:relative;width:100%;height:100%;border-radius:48px;overflow:hidden;background:${C.bg}}
  .app{position:absolute;left:0;top:0;width:390px;height:844px;transform:scale(${SCALE.toFixed(4)});transform-origin:0 0;color:${C.text}}
  .sc{position:absolute;inset:0;background:${C.bg};padding:26px 20px}
  .swap{animation:swap .2s ease-out}
  @keyframes swap{from{opacity:0}to{opacity:1}}
  .top{display:flex;gap:14px;align-items:flex-start;margin-bottom:20px}
  .x{width:36px;height:36px;border-radius:18px;background:${C.surface2};display:flex;align-items:center;justify-content:center;font-size:16px;flex:none}
  .st{font-size:22px;font-weight:700}
  .sd{font-size:13px;color:${C.text2};margin-top:3px;line-height:1.35}
  .lab{font-size:13px;font-weight:600;margin-bottom:8px}
  .ta{min-height:150px;border:1.5px solid ${C.lineStrong};border-radius:16px;background:${C.surface};padding:16px;font-size:16px;line-height:1.45}
  .caret{display:inline-block;width:2px;height:19px;background:${C.accent};vertical-align:-3px;margin-left:1px}
  .hint{font-size:12px;color:${C.text3};margin-top:10px;line-height:1.4}
  .cta{width:100%;min-height:54px;border-radius:27px;background:${C.ctaBg};color:${C.ctaFg};font-size:16px;font-weight:700;
    display:flex;align-items:center;justify-content:center;margin-top:6px}
  .rcard{background:${C.surface};border-radius:14px;padding:13px 14px;margin-bottom:10px}
  .rrow{display:flex;gap:11px;align-items:flex-start}
  .check{width:20px;height:20px;border-radius:5px;background:${C.accent};color:${C.bg};font-size:13px;font-weight:800;display:flex;align-items:center;justify-content:center;flex:none;margin-top:2px}
  .said{font-size:11.5px;color:${C.text3}}
  .fname{font-size:15px;font-weight:600;line-height:1.25;margin-top:2px}
  .rk{font-size:14px;font-weight:700;white-space:nowrap;padding-top:14px}
  .grams{margin:9px 0 0 31px;display:inline-block;padding:6px 12px;border-radius:10px;border:1.5px solid ${C.line};font-size:14px;color:${C.text2}}
  .grams span{color:${C.text};font-weight:700}
  .tap{position:absolute;width:24%;aspect-ratio:1;margin:-12% 0 0 -12%;border-radius:50%;background:${C.accent};animation:tap .5s ease-out}
  @keyframes tap{0%{opacity:0;transform:scale(.15)}30%{opacity:.6;transform:scale(.75)}100%{opacity:0;transform:scale(1.6)}}
  .chip{position:absolute;padding:24px 32px;border-radius:34px}
  .chip b{display:block;font-size:64px;font-weight:800;letter-spacing:-.03em;line-height:1;white-space:nowrap}
  .chip span{display:block;margin-top:8px;font-size:28px;font-weight:700;opacity:.85;white-space:nowrap}
  .burst{position:absolute;left:50%;top:50%;width:0;height:0}
  .burst i{position:absolute;left:-9px;top:-9px;width:18px;height:18px;border-radius:50%;background:currentColor;
    animation:burst .6s cubic-bezier(.1,.7,.3,1);animation-delay:var(--d)}
  @keyframes burst{0%{opacity:0;transform:rotate(var(--a)) translateX(60px) scale(1.2)}
    4%{opacity:1;transform:rotate(var(--a)) translateX(70px) scale(1.2)}
    to{opacity:0;transform:rotate(var(--a)) translateX(300px) scale(.15)}}

  .bars{position:absolute;left:70px;right:70px;top:560px;display:flex;flex-direction:column;gap:56px}
  .plab{display:flex;justify-content:space-between;align-items:baseline;font-size:44px;font-weight:700;margin-bottom:18px}
  .plab b{font-size:76px;font-weight:800;color:${C.accent}}
  .track{position:relative;height:56px;border-radius:28px;background:${C.surface2};overflow:hidden}
  .fill{height:100%;border-radius:28px;transform-origin:left}
  .grow{animation:grow .7s ${SNAP}}
  @keyframes grow{from{transform:scaleX(0)}to{transform:none}}
  .band{position:absolute;top:0;bottom:0;background:${C.sage};opacity:.45}
  .ref{display:flex;align-items:center;gap:18px;font-size:36px;font-weight:600;color:${C.text2}}
  .sw{width:44px;height:30px;border-radius:8px;background:${C.sage};opacity:.6;flex:none}
  .verdict{align-self:center;padding:22px 40px;border-radius:999px;font-size:48px;font-weight:800}

  .solo{position:absolute;left:290px;width:500px;top:520px}
  .olist{position:absolute;left:60px;right:60px;top:950px;display:flex;flex-direction:column;align-items:center;gap:14px}
  .ing.big{font-size:44px;color:#3A2F17}
  .chips2{position:absolute;left:40px;right:40px;top:1210px;display:flex;justify-content:center;gap:28px}
  .chips2 .chip{position:relative}

  .center{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 60px 240px}
  .ask{margin-top:70px;padding:24px 46px;border-radius:999px;font-size:50px;font-weight:800}
  .brand{display:flex;align-items:center;gap:22px;margin-top:80px}
  .mark{width:130px;height:auto}
  .draw{stroke-dasharray:1;animation:draw .42s cubic-bezier(.6,0,.2,1)}
  @keyframes draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
  .wordmark{font-size:96px;font-weight:800;letter-spacing:-.045em;line-height:1}
  `
}

function videoHtml() {
  const scenes = [hookScene(), appScene(), revealScene(), proteinScene(), bonusScene(), outroScene()]
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"/>${FONT}<style>${css()}</style></head><body>
${scenes.join('\n')}
<script>
  const animations = document.getAnimations()
  const counters = [...document.querySelectorAll('[data-count]')].map((el) => ({ el, ...JSON.parse(el.dataset.count) }))
  const typers = [...document.querySelectorAll('[data-type]')].map((el) => ({ el, ...JSON.parse(el.dataset.type) }))
  const pulsers = [...document.querySelectorAll('[data-beat]')].map((el) => ({ el, amount: Number(el.dataset.beat) }))
  const BEAT = ${BEAT}, DROP = ${T.build}, LAST_BEAT = ${T.outro}
  const format = (value, decimals) =>
    value.toLocaleString('fr-FR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).replace(/\\u202f/g, ' ')
  window.__seek = (seconds) => {
    for (const animation of animations) animation.currentTime = seconds * 1000
    for (const c of counters) {
      const p = Math.min(1, Math.max(0, (seconds - c.start) / c.duration))
      c.el.textContent = c.prefix + format(c.from + (c.to - c.from) * (1 - Math.pow(1 - p, 3)), c.decimals) + c.suffix
    }
    for (const t of typers) {
      const p = Math.min(1, Math.max(0, (seconds - t.start) / t.duration))
      t.el.textContent = t.text.slice(0, Math.round(t.text.length * p))
      if (p < 1 && seconds >= t.start - 0.4) {
        const caret = document.createElement('span'); caret.className = 'caret'; t.el.append(caret)
      }
    }
    const sinceBeat = seconds < DROP ? Infinity : seconds - Math.min(LAST_BEAT, DROP + Math.floor((seconds - DROP) / BEAT) * BEAT)
    for (const p of pulsers) p.el.style.transform = 'scale(' + (1 + p.amount * Math.exp(-sinceBeat * 9)) + ')'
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
      '-i', MUSIC_FILE, ...(voice ? ['-i', VOICE_FILE] : []),
      ...(voice
        ? ['-filter_complex', '[1:a]volume=0.25[m];[2:a]volume=2.4[v];[m][v]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[a]', '-map', '0:v', '-map', '[a]']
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

async function renderStills(browser, times) {
  const page = await openPage(browser)
  for (const seconds of times) {
    await page.evaluate((value) => window.__seek(value), seconds)
    await page.screenshot({ path: path.join(OUT, `_still-petit-dej-${seconds.toFixed(2)}.png`), type: 'png' })
  }
  await page.close()
}

async function main() {
  console.log('Totaux Ciqual :', JSON.stringify(TOTAL))
  const stills = process.argv.find((arg) => arg.startsWith('--frames='))?.slice(9).split(',').map(Number)
  await mkdir(OUT, { recursive: true })
  if (!stills) {
    await writeFile(
      MUSIC_FILE,
      synthesizeMusic({ duration: T.end, drop: T.build, hits: [T.build, T.app, T.reveal, T.protein, T.bonus], finalHit: T.outro }),
    )
  }
  const browser = await chromium.launch()
  try {
    if (stills) await renderStills(browser, stills)
    else await renderVideo(browser)
  } finally {
    await browser.close()
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
