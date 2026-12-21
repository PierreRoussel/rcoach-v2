/**
 * Short « Kilos ou reps ? » (surcharge progressive) — 1080 × 1920, 32 s, 60 i/s, musique maison.
 * Même pipeline que `breakfast-duel-video.mjs` : question dès la 1re seconde → RCoach donne la réponse.
 *
 * Usage :
 *   node assets/play-store/source/overload-video.mjs                 # MP4
 *   node assets/play-store/source/overload-video.mjs --frames=1,9,13 # images fixes (PNG)
 * Voix off (à générer avant le MP4) :
 *   powershell -ExecutionPolicy Bypass -File assets/play-store/source/surcharge-voix/build-voice.ps1
 * Sortie : assets/play-store/video/rcoach-surcharge-1080x1920.mp4
 *
 * Ce que montre la vidéo = ce que fait l'appli (`src/lib/workout/progressive-overload.ts`) :
 *   - référence : dernière série de travail de la séance précédente (échauffement exclu) ;
 *   - exercice polyarticulaire : fourchette 6–8 reps ; sous 8 → +1 rep à la même charge ;
 *     à 8 → charge + incrément et reps − 1 (min 6). Incrément : +5 kg à la barre dès 80 kg, sinon +2,5 kg ;
 *   - isolation : 8–12 reps, +1 kg (non montré, cité dans la légende) ;
 *   - RPE ≥ 9 sur la série de référence → « Charge adaptée », pas de progression ;
 *   - « Appliquer » remplit les séries de travail uniquement.
 *   Exemple montré (développé couché à la barre) : 80 kg × 8 @ 7 → « +5 kg à 7 reps » (85 kg × 7),
 *   conforme au test « uses +5 kg on a barbell compound from 80 kg » de progressive-overload.test.ts.
 *
 * Sources (dans la légende, pas à l'écran) :
 *   Plotkin et al., PeerJ 2022;10:e14142 — progression par la charge ou par les reps : deux stratégies viables (8 sem.).
 *   ACSM Position Stand, Med Sci Sports Exerc 2009;41(3):687-708 — surcharge par la charge ou par les reps ;
 *     +2–10 % de charge quand on dépasse de 1–2 reps la cible sur deux séances consécutives.
 *   Zourdos et al., J Strength Cond Res 2016;30(1):267-75 — échelle RPE/RIR : RPE 9 = 1 rep en réserve.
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
const MUSIC_FILE = path.join(OUT, 'rcoach-surcharge-music.wav')
const VIDEO_FILE = path.join(OUT, 'rcoach-surcharge-1080x1920.mp4')
/** Voix off générée par `surcharge-voix/build-voice.ps1`, déjà calée sur le montage. */
const VOICE_FILE = path.join(OUT, 'rcoach-surcharge-voix.wav')
const FPS = 60
const W = 1080
const H = 1920

/* ---------- Exemple (règle réelle de l'appli, exercice polyarticulaire à la barre) ---------- */

const EX = {
  weight: 80,
  reps: [6, 7, 8], // séances 1 → 3 : +1 rep à charge égale jusqu'au plafond (8)
  repMin: 6,
  repCeiling: 8,
  increment: 5, // barre et charge ≥ 80 kg
  rpe: 7,
}
EX.nextWeight = EX.weight + EX.increment
EX.nextReps = Math.max(EX.repCeiling - 1, EX.repMin)
/** Message exact produit par `suggestWeightedOverload` pour cet exemple. */
const HINT_MESSAGE = `Dernière séance : ${EX.weight} kg x ${EX.repCeiling} @ ${EX.rpe}. Plafond atteint — +${EX.increment} kg à ${EX.nextReps} reps.`

/* ---------- Montage (multiples d'une mesure : 2 s à 120 BPM) ---------- */

const T = { hook: 0, drop: 2, science: 4, reps: 8, load: 12, app: 16, rpe: 22, outro: 26, ask: 28.6, end: 32 }
const SNAP = 'cubic-bezier(.16,1,.3,1)'
const SPRING = 'cubic-bezier(.3,1.75,.45,1)'
const CREAM = BACKDROPS.cream
const GOLD = BACKDROPS.gold
const DARK = BACKDROPS.dark
const INK = '#1A1B1F'
const at = (seconds) => `animation-delay:${seconds.toFixed(2)}s`
const fr = (value) => String(value).replace('.', ',')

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

/** Valeur qui change par paliers (texte et/ou position), avec un petit rebond à chaque palier. */
const steps = (list) => `data-steps='${JSON.stringify(list)}'`

/* ---------- Illustrations (aplats, sans dégradé ni ombre) ---------- */

function barbellSvg(start) {
  const drop = (time) => `class="drop" style="${at(time)}"`
  const plates = [
    { x: 88, w: 22, h: 190, fill: INK },
    { x: 62, w: 22, h: 150, fill: C.accent },
    { x: 40, w: 18, h: 110, fill: INK },
  ]
  const pairs = plates
    .map((plate, i) => {
      const y = 202 - plate.h / 2
      const mirror = 400 - plate.x - plate.w
      return `<g ${drop(start + i * BEAT)}>
        <rect x="${plate.x}" y="${y}" width="${plate.w}" height="${plate.h}" rx="7" fill="${plate.fill}"/>
        <rect x="${mirror}" y="${y}" width="${plate.w}" height="${plate.h}" rx="7" fill="${plate.fill}"/></g>`
    })
    .join('')
  return `<svg viewBox="0 0 400 330" class="food" aria-hidden="true">
    <rect x="8" y="195" width="384" height="14" rx="7" fill="#4C4942"/>
    <rect x="18" y="190" width="98" height="24" rx="6" fill="#8A8F99"/>
    <rect x="284" y="190" width="98" height="24" rx="6" fill="#8A8F99"/>
    <rect x="114" y="180" width="12" height="44" rx="4" fill="#4C4942"/>
    <rect x="274" y="180" width="12" height="44" rx="4" fill="#4C4942"/>
    ${pairs}
  </svg>`
}

function repTicksSvg(start, accent) {
  const ticks = Array.from({ length: 8 }, (_, i) => {
    const last = i === 7
    return `<g class="drop" style="${at(start + i * 0.17)}"><rect x="${38 + i * 43}" y="${last ? 96 : 120}" width="26" height="${last ? 200 : 176}" rx="13" fill="${last ? accent : INK}"/></g>`
  }).join('')
  return `<svg viewBox="0 0 400 330" class="food" aria-hidden="true">${ticks}
    <rect x="20" y="310" width="360" height="8" rx="4" fill="#DCD2BC"/></svg>`
}

function checkBadge(label, color, ink, delay) {
  return `<div class="okcol pop" style="${at(delay)}">
    <div class="okdot" style="background:${color};color:${ink}">${burst(color, delay)}
      <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M12 25 L21 34 L37 15" fill="none" stroke="${ink}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" pathLength="1" class="draw" style="${at(delay + 0.15)}"/></svg>
    </div>
    <div class="oklab">${label}</div>
  </div>`
}

/** Carte « charge × reps » + fourchette 6–8 (exemple). */
function liftCard({ kg, reps, session, marker, theme, chip }) {
  const ticks = [6, 7, 8]
    .map((value, i) => `<span style="left:${i * 50}%">${value}</span>`)
    .join('')
  return `<div class="lift" style="background:${theme.card};color:${theme.cardText}">
    <div class="tag" style="background:${theme.tagBg};color:${theme.tagFg}">Exemple</div>
    <div class="session"><span ${steps(session)}>${session[0].v}</span></div>
    <div class="numbers">
      <span class="num" ${steps(kg)}>${kg[0].v}</span><span class="unit">kg</span>
      <span class="times">×</span><span class="num" ${steps(reps)}>${reps[0].v}</span>
    </div>
    <div class="range">
      <div class="rtrack" style="background:${theme.track}"><div class="rfill" ${steps(marker)} style="background:${theme.fill}"></div></div>
      <div class="rknob" ${steps(marker)} style="background:${theme.fill};border-color:${theme.card}"></div>
      <div class="rticks" style="color:${theme.sub}">${ticks}</div>
    </div>
    ${chip ?? ''}
  </div>`
}

/* ---------- Écran RCoach (390 × 844, rendu en direct dans le téléphone) ---------- */

function appScreen() {
  const tapAt = T.app + 3.2
  const row = (n, prev, { warm = false, kg = EX.weight, reps = EX.repCeiling } = {}) => {
    const after = warm ? null : tapAt + 0.12 + n * 0.1
    const cell = (before, next) =>
      after == null ? `<span class="v">${before}</span>` : `<span class="v"><span ${steps([{ t: -1, v: before }, { t: after, v: next }])}>${before}</span></span>`
    return `<div class="srow${warm ? ' warm' : ''}">
      <span class="n">${warm ? 'É' : n}</span><span class="prev">${prev}</span>
      ${cell(String(kg), String(EX.nextWeight))}${cell(String(reps), String(EX.nextReps))}
      <span class="box"></span>
    </div>`
  }
  return `<div class="app"><div class="sc">
    <div class="row">
      <div><div class="eyebrow">SÉANCE EN COURS</div><div class="h1">Haut du corps</div></div>
      <span class="pilltime">● 12:08</span>
    </div>
    <div class="card">
      <div class="row"><div class="ex">Développé couché</div><span class="pill">Barre</span></div>
      <div class="hintbox fold" style="${at(tapAt + 0.35)}">
        <p>${HINT_MESSAGE}</p>
        <p class="small">Appliqué aux séries de travail uniquement.</p>
        <div class="acts"><span class="soft">Appliquer</span><span class="outline">Ajuster</span><span class="close">✕</span></div>
      </div>
      <div class="shead"><span>#</span><span>PRÉC.</span><span>KG</span><span>REPS</span><span></span></div>
      ${row(0, '40 kg × 10', { warm: true, kg: 40, reps: 10 })}
      ${row(1, `${EX.weight} kg × 8`)}
      ${row(2, `${EX.weight} kg × 8`)}
      ${row(3, `${EX.weight} kg × 8`)}
    </div>
    <div class="card next"><div class="ex" style="font-size:16px">Tirage vertical</div><span class="pill">À suivre</span></div>
  </div></div>`
}

/* ---------- Scènes ---------- */

function hookScene() {
  return `<section class="scene" style="background:${CREAM.bg};color:${CREAM.text};animation:none">
    <div class="stage" style="${at(T.science - 0.3)}">
      <div class="stage" style="${at(1.25)}"><div class="copy"><div class="title huge">${kinetic('Tu\n*stagnes ?*', { start: 0, accent: CREAM.hi, stagger: 0.06 })}</div></div></div>
      <div class="copy"><div class="title huge">${kinetic('Kilos\n*ou reps ?*', { start: 1.45, accent: CREAM.hi, stagger: 0.06 })}</div></div>
      <div class="pair">
        <div class="side">${barbellSvg(0.6)}<div class="lab pop" style="background:${INK};color:${C.accent};${at(T.drop)}">+ kg</div></div>
        <div class="side">${repTicksSvg(0.7, CREAM.hi)}<div class="lab pop" style="background:${INK};color:${C.accent};${at(T.drop + 0.25)}">+ reps</div></div>
      </div>
    </div>
  </section>`
}

function scienceScene() {
  return `<div class="flash" style="background:${C.accent};--ox:50%;--oy:100%;${at(T.science)}"></div>
  <section class="scene" style="background:${DARK.bg};color:${DARK.text};--ox:50%;--oy:100%;${at(T.science + 0.07)}">
    <div class="stage" style="${at(T.reps - 0.3)}">
      <div class="beat" data-beat="0.05">${ARC_SVG(DARK.arc).replace('class="arc"', `class="arc" style="${at(T.science)}"`)}</div>
      <div class="copy"><div class="title">${kinetic('Les deux\n*marchent*', { start: T.science + 0.15, accent: DARK.hi })}</div></div>
      <div class="oks">
        ${checkBadge('+ kg', C.accent, C.bg, T.science + 0.8)}
        ${checkBadge('+ reps', C.sage, C.bg, T.science + 1.3)}
      </div>
    </div>
  </section>`
}

const GOLD_CARD = { card: INK, cardText: '#F3EFE8', tagBg: C.accent, tagFg: INK, track: '#3A4250', fill: C.accent, sub: '#B5B1A9' }
const CREAM_CARD = { card: '#FFFEFB', cardText: INK, tagBg: INK, tagFg: C.accent, track: '#E6DECD', fill: INK, sub: '#4C4942' }
const pct = (reps) => ((reps - EX.repMin) / (EX.repCeiling - EX.repMin)) * 100

function repsScene() {
  const s = T.reps
  const marks = [s + 0.9, s + 1.9, s + 2.9] // une séance par mesure
  return `<div class="flash" style="background:${INK};--ox:0%;--oy:50%;${at(s)}"></div>
  <section class="scene" style="background:${GOLD.bg};color:${GOLD.text};--ox:0%;--oy:50%;${at(s + 0.07)}">
    <div class="stage" style="${at(T.load - 0.3)}">
      <div class="copy"><div class="title">${kinetic("D'abord,\n*les reps*", { start: s + 0.15, accent: GOLD.hi })}</div></div>
      <div class="liftwrap pop" style="${at(s + 0.35)}">
        ${liftCard({
          theme: GOLD_CARD,
          kg: [{ t: -1, v: String(EX.weight) }],
          reps: EX.reps.map((value, i) => ({ t: i === 0 ? -1 : marks[i], v: String(value) })),
          session: EX.reps.map((_, i) => ({ t: i === 0 ? -1 : marks[i], v: `Séance ${i + 1}` })),
          marker: EX.reps.map((value, i) => ({ t: i === 0 ? -1 : marks[i], x: pct(value) })),
        })}
      </div>
    </div>
  </section>`
}

function loadScene() {
  const s = T.load
  const flip = s + 1.4
  const chip = `<div class="plus pop" style="background:${C.accent};color:${INK};${at(flip)}">${burst(C.accent, flip)}+${EX.increment} kg</div>`
  return `<div class="flash" style="background:${C.accent};--ox:100%;--oy:50%;${at(s)}"></div>
  <section class="scene" style="background:${CREAM.bg};color:${CREAM.text};--ox:100%;--oy:50%;${at(s + 0.07)}">
    <div class="stage" style="${at(T.app - 0.3)}">
      <div class="copy"><div class="title">${kinetic('Puis\n*la charge*', { start: s + 0.15, accent: CREAM.hi })}</div></div>
      <div class="liftwrap">
        ${liftCard({
          theme: CREAM_CARD,
          kg: [{ t: -1, v: String(EX.weight) }, { t: flip, v: String(EX.nextWeight) }],
          reps: [{ t: -1, v: String(EX.repCeiling) }, { t: flip + 0.35, v: String(EX.nextReps) }],
          session: [{ t: -1, v: 'Séance 3' }, { t: flip, v: 'Séance 4' }],
          marker: [{ t: -1, x: 100 }, { t: flip + 0.35, x: pct(EX.nextReps) }],
          chip,
        })}
      </div>
    </div>
  </section>`
}

const PHONE = { w: 760, left: 160, top: 380, tilt: -2 }
const PHONE_H = Math.round((PHONE.w - 28) * (844 / 390) + 28)
const SCALE = (PHONE.w - 28) / 390

function appScene() {
  const s = T.app
  return `<div class="flash" style="background:${C.accent};--ox:50%;--oy:100%;${at(s)}"></div>
  <section class="scene" style="background:${DARK.bg};color:${DARK.text};--ox:50%;--oy:100%;${at(s + 0.07)}">
    <div class="stage" style="${at(T.rpe - 0.3)}">
      <div class="beat" data-beat="0.05">${ARC_SVG(DARK.arc).replace('class="arc"', `class="arc" style="${at(s)}"`)}</div>
      <div class="copy" style="top:110px"><div class="title" style="font-size:80px">${kinetic('Calculé\n*pour toi*', { start: s + 0.2, accent: DARK.hi })}</div></div>
      <div class="phone pop-up" style="${at(s + 0.15)}"><div class="bezel"><div class="screen">${appScreen()}
        <div class="tap" style="left:20%;top:28.5%;${at(s + 3.2)}"></div></div></div></div>
    </div>
  </section>`
}

function rpeScene() {
  const s = T.rpe
  const land = s + 1.1
  const cells = [6, 7, 8, 9, 10]
    .map((value) => {
      const hot = value >= 9
      return `<div class="cell${hot ? ' hot' : ''}" style="${hot ? at(land + (value - 9) * 0.12) : ''}"><span>${value}</span></div>`
    })
    .join('')
  return `<div class="flash" style="background:${INK};--ox:50%;--oy:0%;${at(s)}"></div>
  <section class="scene" style="background:${GOLD.bg};color:${GOLD.text};--ox:50%;--oy:0%;${at(s + 0.07)}">
    <div class="stage" style="${at(T.outro - 0.3)}">
      <div class="copy"><div class="title huge">${kinetic('Trop dur ?', { start: s + 0.15, accent: GOLD.hi })}</div></div>
      <div class="rpe">
        <div class="rpelab pop" style="${at(s + 0.5)}">RPE</div>
        <div class="cells pop" style="${at(s + 0.55)}">${cells}
          <div class="pin" ${steps([{ t: -1, x: 0 }, { t: s + 0.75, x: 20 }, { t: s + 0.9, x: 40 }, { t: land, x: 60 }])}></div>
        </div>
        <div class="adapt pop" style="background:${INK};color:${C.sage};${at(land + 0.9)}">${burst(INK, land + 0.9)}✓ Charge adaptée</div>
      </div>
    </div>
  </section>`
}

function outroScene() {
  const s = T.outro
  return `<div class="flash" style="background:${C.accent};--ox:50%;--oy:50%;${at(s)}"></div>
  <section class="scene" style="background:${DARK.bg};color:${DARK.text};--ox:50%;--oy:50%;${at(s + 0.07)}">
    <div class="stage" style="${at(T.ask - 0.3)}">
      <div class="center"><div class="title huge">${kinetic('Une rep\n*à la fois*', { start: s + 0.12, accent: DARK.hi })}</div></div>
    </div>
    <div class="center">
      <div class="ask pop" style="background:${C.accent};color:${C.bg};${at(T.ask)}">Et toi, tu notes ?</div>
      <div class="brand pop" style="${at(T.ask + 0.5)}">${brandMark({ track: C.text, gauge: C.accent, r: C.text, drawAt: T.ask + 0.6 })}<div class="wordmark">rcoach</div></div>
    </div>
  </section>`
}

/* ---------- Page ---------- */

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
  .copy{position:absolute;left:60px;right:60px;top:230px;text-align:center}
  .title{font-size:110px;font-weight:800;line-height:1.02;letter-spacing:-.035em}
  .title.huge{font-size:140px}
  .w{display:inline-block;overflow:hidden;vertical-align:top;padding:.08em .02em .16em;margin:-.08em -.02em -.16em}
  .w > span{display:inline-block;animation:word .45s ${SNAP}}
  @keyframes word{from{transform:translateY(118%) rotate(7deg)}to{transform:none}}
  .pop{animation:pop .45s ${SPRING}}
  @keyframes pop{from{opacity:0;transform:scale(.2) rotate(-12deg)}to{opacity:1;transform:rotate(var(--tilt,0deg))}}
  [data-steps]{display:inline-block}

  .pair{position:absolute;left:40px;right:120px;top:730px;display:grid;grid-template-columns:1fr 1fr;gap:30px}
  .side{display:flex;flex-direction:column;align-items:center}
  .food{width:100%;height:auto;overflow:visible}
  .drop{transform-box:fill-box;transform-origin:center;animation:drop .55s cubic-bezier(.3,1.5,.5,1)}
  @keyframes drop{from{transform:translateY(-420px);opacity:0}30%{opacity:1}to{transform:none;opacity:1}}
  .lab{margin-top:36px;padding:18px 40px;border-radius:999px;font-size:60px;font-weight:800;white-space:nowrap}

  .beat{position:absolute;left:540px;top:1150px;width:0;height:0}
  .arc{position:absolute;left:-850px;top:-850px;width:1700px;height:1700px;opacity:.12;animation:spin 6s linear}
  @keyframes spin{from{transform:rotate(-70deg)}to{transform:rotate(60deg)}}
  .oks{position:absolute;left:60px;right:140px;top:800px;display:flex;justify-content:center;gap:70px}
  .okcol{display:flex;flex-direction:column;align-items:center;gap:34px}
  .okdot{position:relative;width:250px;height:250px;border-radius:50%;display:flex;align-items:center;justify-content:center}
  .okdot svg{width:150px;height:150px;position:relative}
  .oklab{font-size:72px;font-weight:800;white-space:nowrap}

  .liftwrap{position:absolute;left:70px;right:150px;top:780px}
  .lift{position:relative;border-radius:48px;padding:56px 56px 64px}
  .tag{position:absolute;left:44px;top:-30px;padding:12px 28px;border-radius:999px;font-size:36px;font-weight:800}
  .session{font-size:44px;font-weight:700;opacity:.8}
  .numbers{display:flex;align-items:baseline;gap:18px;margin-top:18px;white-space:nowrap}
  .num{font-size:190px;font-weight:800;letter-spacing:-.05em;line-height:1}
  .unit{font-size:72px;font-weight:800}
  .times{font-size:110px;font-weight:700;opacity:.55;margin:0 6px 0 20px}
  .range{position:relative;margin:64px 26px 0;height:110px}
  .rtrack{position:absolute;left:0;right:0;top:0;height:30px;border-radius:15px;overflow:hidden}
  .rfill{position:absolute;left:0;top:0;bottom:0;border-radius:15px;transition:none}
  .rknob{position:absolute;top:-15px;width:60px;height:60px;margin-left:-30px;border-radius:50%;border:8px solid}
  .rticks{position:absolute;left:0;right:0;top:62px;font-size:40px;font-weight:800}
  .rticks span{position:absolute;transform:translateX(-50%)}
  .plus{position:absolute;right:-20px;top:-70px;padding:22px 36px;border-radius:999px;font-size:64px;font-weight:800;--tilt:6deg;white-space:nowrap}

  .phone{position:absolute;left:${PHONE.left}px;top:${PHONE.top}px;width:${PHONE.w}px;height:${PHONE_H}px;--tilt:${PHONE.tilt}deg}
  .pop-up{animation:up .7s cubic-bezier(.2,.8,.3,1)}
  @keyframes up{from{transform:translateY(900px) rotate(10deg)}to{transform:rotate(var(--tilt))}}
  .bezel{width:100%;height:100%;border-radius:60px;padding:14px;background:#0F1319}
  .screen{position:relative;width:100%;height:100%;border-radius:48px;overflow:hidden;background:${C.bg}}
  .app{position:absolute;left:0;top:0;width:390px;height:844px;transform:scale(${SCALE.toFixed(4)});transform-origin:0 0;color:${C.text}}
  .sc{position:absolute;inset:0;background:${C.bg};padding:24px 18px;display:flex;flex-direction:column;gap:14px}
  .row{display:flex;align-items:center;justify-content:space-between;gap:12px}
  .eyebrow{font-size:12px;font-weight:600;letter-spacing:.12em;color:${C.accent}}
  .h1{font-size:26px;font-weight:700;margin-top:6px;letter-spacing:-.01em}
  .pilltime{font-size:12px;font-weight:600;padding:5px 11px;border-radius:12px;background:${C.surface2};color:${C.sage}}
  .card{background:${C.surface};border-radius:20px;padding:16px}
  .card.next{display:flex;align-items:center;justify-content:space-between}
  .ex{font-size:18px;font-weight:700}
  .pill{display:inline-flex;padding:5px 11px;border-radius:12px;font-size:12px;font-weight:600;background:${C.surface2};color:${C.accent}}
  .hintbox{margin-top:12px;border-radius:12px;background:${C.surface2};padding:10px 12px;font-size:13px;line-height:1.4;color:${C.text};
    display:flex;flex-direction:column;gap:8px;max-height:200px;overflow:hidden}
  .hintbox .small{font-size:10px;color:${C.text3}}
  .fold{animation:fold .3s ease-in}
  @keyframes fold{from{max-height:200px;opacity:1}to{max-height:0;opacity:0;padding-top:0;padding-bottom:0;margin-top:0}}
  .acts{display:flex;gap:8px;align-items:center}
  .soft,.outline{height:28px;padding:0 12px;border-radius:14px;font-size:12px;font-weight:700;display:flex;align-items:center}
  .soft{background:color-mix(in srgb, ${C.accent} 26%, transparent);color:${C.accent}}
  .outline{border:1.5px solid ${C.line};color:${C.text}}
  .close{margin-left:auto;color:${C.text3};font-size:13px;width:28px;text-align:center}
  .shead,.srow{display:grid;grid-template-columns:24px 1fr 56px 50px 24px;gap:10px;align-items:center}
  .shead{margin-top:14px;font-size:11px;font-weight:600;letter-spacing:.08em;color:${C.text3}}
  .srow{padding:9px 0;font-weight:700}
  .srow .prev{font-size:12px;font-weight:500;color:${C.text3}}
  .srow .v{font-size:17px}
  .srow.warm{color:${C.text3}}
  .srow .box{width:24px;height:24px;border-radius:12px;border:2px solid ${C.line}}
  .tap{position:absolute;width:22%;aspect-ratio:1;margin:-11% 0 0 -11%;border-radius:50%;background:${C.accent};animation:tap .5s ease-out}
  @keyframes tap{0%{opacity:0;transform:scale(.15)}30%{opacity:.6;transform:scale(.75)}100%{opacity:0;transform:scale(1.6)}}

  .rpe{position:absolute;left:70px;right:150px;top:760px;display:flex;flex-direction:column;align-items:center}
  .rpelab{font-size:64px;font-weight:800;letter-spacing:.04em}
  .cells{position:relative;margin-top:40px;width:100%;display:grid;grid-template-columns:repeat(5,1fr);gap:14px}
  .cell{height:170px;border-radius:30px;background:#FFFEFB;display:flex;align-items:center;justify-content:center;font-size:76px;font-weight:800;color:${INK};position:relative;overflow:hidden}
  .cell span{position:relative}
  .cell.hot::before{content:'';position:absolute;inset:0;background:${INK};transform-origin:bottom;animation:fillup .35s ${SNAP};animation-delay:inherit}
  .cell.hot span{color:${C.accent}}
  .cell.hot span{animation:turn .01s linear;animation-delay:inherit}
  @keyframes fillup{from{transform:scaleY(0)}to{transform:none}}
  @keyframes turn{from{color:${INK}}to{color:${C.accent}}}
  .pin{position:absolute;top:-58px;width:20%;height:0;display:flex;justify-content:center}
  .pin::after{content:'';width:0;height:0;border-left:26px solid transparent;border-right:26px solid transparent;border-top:36px solid ${INK}}
  .adapt{position:relative;margin-top:90px;padding:30px 52px;border-radius:999px;font-size:66px;font-weight:800;white-space:nowrap}

  .burst{position:absolute;left:50%;top:50%;width:0;height:0}
  .burst i{position:absolute;left:-9px;top:-9px;width:18px;height:18px;border-radius:50%;background:currentColor;
    animation:burst .6s cubic-bezier(.1,.7,.3,1);animation-delay:var(--d)}
  @keyframes burst{0%{opacity:0;transform:rotate(var(--a)) translateX(60px) scale(1.2)}
    4%{opacity:1;transform:rotate(var(--a)) translateX(70px) scale(1.2)}
    to{opacity:0;transform:rotate(var(--a)) translateX(300px) scale(.15)}}

  .center{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 60px 300px}
  .ask{padding:30px 56px;border-radius:999px;font-size:76px;font-weight:800}
  .brand{display:flex;align-items:center;gap:22px;margin-top:90px}
  .mark{width:130px;height:auto}
  .draw{stroke-dasharray:1;animation:draw .42s cubic-bezier(.6,0,.2,1)}
  @keyframes draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
  .wordmark{font-size:96px;font-weight:800;letter-spacing:-.045em;line-height:1}
  `
}

function videoHtml() {
  const scenes = [hookScene(), scienceScene(), repsScene(), loadScene(), appScene(), rpeScene(), outroScene()]
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"/>${FONT}<style>${css()}</style></head><body>
${scenes.join('\n')}
<script>
  const animations = document.getAnimations()
  const steppers = [...document.querySelectorAll('[data-steps]')].map((el) => ({ el, list: JSON.parse(el.dataset.steps) }))
  const pulsers = [...document.querySelectorAll('[data-beat]')].map((el) => ({ el, amount: Number(el.dataset.beat) }))
  const BEAT = ${BEAT}, DROP = ${T.drop}, LAST_BEAT = ${T.outro}
  window.__seek = (seconds) => {
    for (const animation of animations) animation.currentTime = seconds * 1000
    for (const s of steppers) {
      let current = s.list[0]
      for (const step of s.list) if (seconds >= step.t) current = step
      if (current.v != null) s.el.textContent = current.v
      if (current.x != null) {
        if (s.el.classList.contains('rfill')) s.el.style.width = current.x + '%'
        else s.el.style.left = current.x + '%'
      }
      const since = current.t < 0 ? Infinity : seconds - current.t
      if (current.v != null) s.el.style.transform = 'scale(' + (1 + 0.28 * Math.exp(-since * 9)) + ')'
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

async function renderStills(browser, times, dir) {
  const page = await openPage(browser)
  for (const seconds of times) {
    await page.evaluate((value) => window.__seek(value), seconds)
    await page.screenshot({ path: path.join(dir, `_still-surcharge-${seconds.toFixed(2)}.png`), type: 'png' })
  }
  await page.close()
}

async function main() {
  console.log('Suggestion affichée :', HINT_MESSAGE)
  const stills = process.argv.find((arg) => arg.startsWith('--frames='))?.slice(9).split(',').map(Number)
  const stillDir = process.argv.find((arg) => arg.startsWith('--out='))?.slice(6) ?? OUT
  await mkdir(OUT, { recursive: true })
  if (!stills) {
    await writeFile(
      MUSIC_FILE,
      synthesizeMusic({ duration: T.end, drop: T.drop, hits: [T.drop, T.science, T.reps, T.load, T.app, T.rpe], finalHit: T.outro }),
    )
  }
  const browser = await chromium.launch()
  try {
    if (stills) await renderStills(browser, stills, stillDir)
    else await renderVideo(browser)
  } finally {
    await browser.close()
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
