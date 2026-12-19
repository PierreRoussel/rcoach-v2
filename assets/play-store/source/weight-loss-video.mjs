/**
 * Vidéo « Perdre 2,5 kg sainement : combien de temps ? » — format court (Shorts / Reels / TikTok).
 * Même moteur que `promo-video.mjs` : animations CSS en pause positionnées image par image,
 * musique synthétisée (120 BPM), encodage MP4 via ffmpeg.
 *
 * Usage :
 *   node assets/play-store/source/weight-loss-video.mjs            # vertical + paysage
 *   node assets/play-store/source/weight-loss-video.mjs vertical   # 1080 × 1920
 *   node assets/play-store/source/weight-loss-video.mjs --frames=3,8,12   # images de contrôle (PNG)
 * Sortie : assets/play-store/video/
 *
 * Repères chiffrés (ordres de grandeur, pas un avis médical) :
 * - rythme sain ≈ 0,5 kg / semaine (0,5 à 1 % du poids par semaine) ;
 * - 1 kg de graisse ≈ 7 700 kcal → 0,5 kg / semaine ≈ 550 kcal de déficit par jour, arrondi à 500 ;
 * - 2,5 kg ≈ 5 semaines, 5 kg ≈ 10 semaines.
 */
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { BEAT, synthesizeMusic } from './promo-music.mjs'
import { brandMark, burst, css, featureScene, kineticTitle } from './promo-video.mjs'
import { ARC_SVG, BACKDROPS, C, FONT, ROOT, dataUrl, dietScreenHtml, ring, screenCss, shootHtml, tapPoint } from './store-screens.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const OUT = path.resolve(__dirname, '../video')
const MUSIC_FILE = path.join(OUT, 'rcoach-perte-2-5kg-music.wav')
const FPS = 60

const FORMATS = {
  vertical: { width: 1080, height: 1920, file: 'rcoach-perte-2-5kg-1080x1920.mp4' },
  landscape: { width: 1920, height: 1080, file: 'rcoach-perte-2-5kg-1920x1080.mp4' },
}

/** Début de chaque scène (secondes), calé sur les mesures (2 s à 120 BPM). */
const T = { hook: 0, answer: 2, curve: 6, goal: 10, diet: 14, coach: 18, outro: 22, cta: 24, end: 26 }
const SCENE_HITS = [T.answer, T.curve, T.goal, T.diet, T.coach, T.outro]

const SNAP = 'cubic-bezier(.16,1,.3,1)'
const SPRING = 'cubic-bezier(.3,1.75,.45,1)'
const at = (seconds) => `animation-delay:${seconds.toFixed(2)}s`

/* ---------- Écrans de l’app (390 × 844) ---------- */

/** Objectif de poids : progression, rythme, date estimée. `lost` = kg déjà perdus. */
function goalScreenHtml({ lost }) {
  const weights = [80, 79.6, 79.5, 79.1, 79.0, 78.7, 78.4, 78.6, 78.2]
  const shown = lost >= 1.5 ? weights : weights.slice(0, 6)
  const x = (i) => 14 + i * 38
  const y = (w) => 20 + (80.2 - w) * 46
  const points = shown.map((w, i) => `${x(i)},${y(w).toFixed(1)}`).join(' ')
  const pct = lost / 2.5
  const row = (label, value, color = C.text) => `<div class="row" style="padding:10px 0;border-top:1px solid ${C.line}">
    <span style="font-size:14px;color:${C.text2}">${label}</span><b style="font-size:16px;color:${color}">${value}</b></div>`
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"/>${FONT}<style>${screenCss}</style></head><body>
  <div class="page">
    <div><div class="eyebrow">MON OBJECTIF</div><h1 class="h1" style="margin-top:6px">Perdre 2,5 kg</h1>
      <div class="sub" style="margin-top:4px">80,0 kg → 77,5 kg · à un rythme sain</div></div>
    <div class="card row" style="gap:18px">
      ${ring({ size: 128, stroke: 12, pct, label: `−${lost.toFixed(1).replace('.', ',')}`, sub: 'sur 2,5 kg' })}
      <div style="flex:1">
        <div style="font-size:13px;color:${C.text2}">Arrivée estimée</div>
        <div style="font-size:26px;font-weight:800;margin-top:4px">23 janv.</div>
        <span class="pill sage" style="margin-top:10px">● Dans les temps</span>
      </div>
    </div>
    <div class="card">
      <div class="row"><b style="font-size:15px">Pesées</b><span style="font-size:12px;color:${C.text3}">5 semaines</span></div>
      <svg width="350" height="130" viewBox="0 0 350 130" style="margin-top:8px;display:block">
        <line x1="14" y1="${y(77.5)}" x2="340" y2="${y(77.5)}" stroke="${C.sage}" stroke-width="2" stroke-dasharray="5 6"/>
        <polyline points="${points}" fill="none" stroke="${C.accent}" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>
        ${shown.map((w, i) => `<circle cx="${x(i)}" cy="${y(w).toFixed(1)}" r="4.5" fill="${C.bg}" stroke="${C.accent}" stroke-width="2.5"/>`).join('')}
        <text x="340" y="${y(77.5) - 8}" text-anchor="end" font-size="11" font-weight="700" fill="${C.sage}">77,5 kg</text>
      </svg>
    </div>
    <div class="card" style="padding:6px 18px">
      ${row('Rythme visé', '−0,5 kg / sem.')}
      ${row('Maintien estimé', '2 350 kcal')}
      ${row('Cible du jour', '1 850 kcal', C.accent)}
    </div>
    <button class="cta" style="margin-top:auto" data-tap>＋ Ajouter ma pesée</button>
  </div></body></html>`
}

/* ---------- Scènes ---------- */

function extraCss(vertical) {
  return `
  .stack{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 80px}
  .kicker{font-size:${vertical ? 44 : 40}px;font-weight:700;animation:pop .45s ${SPRING}}
  .huge{font-size:${vertical ? 300 : 280}px;font-weight:800;letter-spacing:-.06em;line-height:.9;animation:pop .55s ${SPRING}}
  .huge small{display:block;margin-top:.1em;font-size:.38em;letter-spacing:-.03em}
  .row-chips{display:flex;flex-wrap:wrap;justify-content:center;gap:22px;margin-top:${vertical ? 70 : 46}px}
  .row-chips .chip{position:relative}
  .note{margin-top:${vertical ? 56 : 36}px;font-size:${vertical ? 30 : 26}px;font-weight:600;opacity:.75;animation:pop .45s ${SPRING}}
  .curve{width:${vertical ? 940 : 1180}px;height:auto;margin-top:${vertical ? 60 : 30}px}
  .curve .line{stroke-dasharray:1;animation:draw 1.6s cubic-bezier(.45,0,.2,1)}
  .curve .dot{transform-box:fill-box;transform-origin:center;animation:pop .35s ${SPRING}}
  .curve .lbl{animation:pop .4s ${SPRING}}
  .steps{display:flex;flex-direction:column;gap:${vertical ? 26 : 16}px;margin-top:${vertical ? 70 : 40}px;text-align:left}
  .step{display:flex;align-items:center;gap:28px;padding:${vertical ? '26px 40px' : '18px 34px'};border-radius:40px;
    font-size:${vertical ? 46 : 38}px;font-weight:800;animation:slide .45s ${SNAP}}
  .step i{font-style:normal;width:${vertical ? 64 : 54}px;height:${vertical ? 64 : 54}px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:.7em;flex:none}
  .step span{font-weight:600;opacity:.75;font-size:.66em;margin-left:auto;padding-left:24px}
  @keyframes slide{from{opacity:0;transform:translateX(-120px)}to{opacity:1;transform:none}}
  `
}

function hookScene() {
  const b = BACKDROPS.dark
  return `<section class="scene" style="background:${b.bg};color:${b.text};animation:none">
    <div class="stage" style="${at(T.answer - 0.28)}">
      <div class="beat" data-beat="0.05" style="left:50%;top:50%">${ARC_SVG(b.arc).replace('class="arc"', `class="arc" style="${at(0)}"`)}</div>
      <div class="stack">
        <div class="kicker" style="color:${b.sub};${at(0.05)}">Question honnête :</div>
        <div class="title" style="font-size:118px">${kineticTitle('Perdre 2,5 kg\nsainement,\n*combien de temps&nbsp;?*', { start: 0.3, accent: b.hi, stagger: 0.09 })}</div>
      </div>
    </div>
  </section>`
}

function answerScene(vertical) {
  const b = BACKDROPS.gold
  const chip = (value, label, time, count, dark = true) => `<div class="chip${dark ? '' : ' small'}"
    style="background:${dark ? b.chipBg : '#FFFEFB'};color:${dark ? b.chipFg : b.text};${at(time)}">
    ${burst(dark ? b.chipBg : '#FFFEFB', time)}<b data-count='${JSON.stringify({ ...count, start: time, duration: 0.5 })}'>${value}</b><span>${label}</span></div>`
  return `<div class="flash" style="background:#1A1B1F;--ox:50%;--oy:100%;${at(T.answer)}"></div>
  <section class="scene" style="background:${b.bg};color:${b.text};--ox:50%;--oy:100%;${at(T.answer + 0.07)}">
    <div class="stage" style="${at(T.curve - 0.3)}"><div class="stack">
      <div class="kicker" style="${at(T.answer + 0.15)}">Réponse : environ</div>
      <div class="huge" data-beat="0.04" style="${at(T.answer + 0.4)}"><span data-count='${JSON.stringify({ from: 0, to: 5, decimals: 0, prefix: '', suffix: '', start: T.answer + 0.4, duration: 0.6 })}'>5</span><small>semaines</small></div>
      <div class="row-chips">
        ${chip('0,5 kg', 'par semaine', T.answer + 4 * BEAT, { from: 0, to: 0.5, decimals: 1, prefix: '', suffix: ' kg' })}
        ${chip('−500 kcal', 'par jour, pas plus', T.answer + 5 * BEAT, { from: 0, to: 500, decimals: 0, prefix: '−', suffix: ' kcal' }, !vertical)}
      </div>
    </div></div>
  </section>`
}

function curveScene(vertical) {
  const b = BACKDROPS.cream
  const start = T.curve
  // Semaine 0 → 10, 80 → 75 kg, avec de petites variations réalistes.
  const data = [80, 79.4, 79.1, 78.4, 78.0, 77.5, 77.1, 76.4, 76.0, 75.6, 75.0]
  const W = 1000
  const H = vertical ? 560 : 420
  const x = (i) => 60 + i * ((W - 120) / 10)
  const y = (w) => 40 + (80 - w) * ((H - 100) / 5)
  const d = data.map((w, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(w).toFixed(1)}`).join(' ')
  const drawStart = start + 0.6
  const dotAt = (i) => drawStart + (i / 10) * 1.6
  const marker = (i, label, color) => `
    <line x1="${x(i)}" y1="${y(data[i]) + 24}" x2="${x(i)}" y2="${H - 30}" stroke="${color}" stroke-width="3" stroke-dasharray="6 8" class="lbl" style="${at(dotAt(i))}"/>
    <text x="${x(i)}" y="${H}" text-anchor="middle" font-size="34" font-weight="800" fill="${color}" class="lbl" style="${at(dotAt(i) + 0.05)}">${label}</text>`
  return `<div class="flash" style="background:${C.accent};--ox:0%;--oy:50%;${at(start)}"></div>
  <section class="scene" style="background:${b.bg};color:${b.text};--ox:0%;--oy:50%;${at(start + 0.07)}">
    <div class="stage" style="${at(T.goal - 0.3)}"><div class="stack">
      <span class="tag" style="background:${b.tagBg};color:${b.tagFg};${at(start + 0.15)}">ET POUR 5 KG ?</span>
      <div class="title" style="font-size:${vertical ? 92 : 84}px">${kineticTitle('Même rythme,\n*≈ 10 semaines*', { start: start + 0.22, accent: b.hi })}</div>
      <svg class="curve" viewBox="0 0 ${W} ${H + 20}" fill="none">
        <path d="${d}" pathLength="1" class="line" stroke="${b.text}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" style="${at(drawStart)}"/>
        ${data.map((w, i) => `<circle class="dot" cx="${x(i)}" cy="${y(w)}" r="${i === 5 || i === 10 ? 17 : 10}" fill="${i === 5 || i === 10 ? b.hi : b.bg}" stroke="${b.text}" stroke-width="6" style="${at(dotAt(i))}"/>`).join('')}
        ${marker(5, '−2,5 kg · 5 sem.', b.hi)}
        ${marker(10, '−5 kg', b.text)}
      </svg>
      <div class="note" style="${at(start + 3 * BEAT + 0.5)}">Plus vite = plus de muscle perdu… et de reprise.</div>
    </div></div>
  </section>`
}

function coachScene() {
  const b = BACKDROPS.gold
  const start = T.coach
  const steps = [
    ['🎯', 'Objectif fixé', '−2,5 kg'],
    ['🔥', 'Calories calculées', '1 850'],
    ['🏋️', 'Séances suivies', '3 / sem.'],
    ['⚖️', 'Pesées & courbe', 'chaque sem.'],
    ['🔁', 'Ajusté si ça bloque', 'auto'],
  ]
  return `<div class="flash" style="background:#1A1B1F;--ox:50%;--oy:0%;${at(start)}"></div>
  <section class="scene" style="background:${b.bg};color:${b.text};--ox:50%;--oy:0%;${at(start + 0.07)}">
    <div class="stage" style="${at(T.outro - 0.3)}"><div class="stack">
      <span class="tag" style="background:${b.tagBg};color:${b.tagFg};${at(start + 0.15)}">DE A À Z</span>
      <div class="title" style="font-size:92px">${kineticTitle('Rien ne lâche\n*en route*', { start: start + 0.22, accent: b.hi })}</div>
      <div class="steps">
        ${steps.map(([icon, label, value], i) => `<div class="step" style="background:#1A1B1F;color:${C.text};${at(start + 0.9 + i * BEAT * 0.5)}">
          <i style="background:${C.accent};color:#1A1B1F">${icon}</i>${label}<span style="color:${C.accent}">${value}</span></div>`).join('')}
      </div>
    </div></div>
  </section>`
}

function outroScene() {
  const b = BACKDROPS.dark
  return `<div class="flash" style="background:${C.accent};--ox:50%;--oy:50%;${at(T.outro)}"></div>
  <section class="scene" style="background:${b.bg};color:${b.text};--ox:50%;--oy:50%;${at(T.outro + 0.07)}">
    <div class="center">
      <div class="brand">${brandMark({ track: C.text, gauge: C.accent, r: C.text, drawAt: T.outro + 0.2 })}
        <div class="wordmark">${kineticTitle('rcoach', { start: T.outro + 0.3, accent: b.text })}</div></div>
      <div class="title">${kineticTitle('Ton objectif,\n*une date, un plan*', { start: T.outro + 0.6, accent: b.hi, stagger: 0.08 })}</div>
      <div class="cta-beat" data-beat="0.055">
        ${burst(C.accent, T.cta)}
        <div class="cta" style="background:${C.accent};color:${C.bg};${at(T.cta)}">Fixe ton objectif gratuitement</div>
      </div>
      <div class="url" style="color:${b.sub};${at(T.cta + BEAT)}">rcoach.fr · Google Play</div>
    </div>
  </section>`
}

function videoHtml(format, shots) {
  const vertical = format.height > format.width
  const scenes = [
    hookScene(),
    answerScene(vertical),
    curveScene(vertical),
    featureScene({
      start: T.goal, end: T.diet, backdrop: 'dark', vertical, flip: false, origin: ['85%', '100%'],
      tag: 'AVEC RCOACH', title: 'Ton objectif\n*a une date*',
      shotA: shots.goalA, shotB: shots.goalB, tap: shots.goalTap,
      chips: [
        { value: '23 janv.', label: 'arrivée estimée' },
        { value: '−1,5 kg', label: 'déjà perdus', count: { from: 1, to: 1.5, decimals: 1, prefix: '−', suffix: ' kg' } },
      ],
    }),
    featureScene({
      start: T.diet, end: T.coach, backdrop: 'cream', vertical, flip: true, origin: ['15%', '0%'],
      tag: 'CHAQUE JOUR', title: 'Tes calories,\n*sans te priver*',
      shotA: shots.dietA, shotB: shots.dietB, tap: shots.dietTap,
      chips: [
        { value: '1 847 kcal', label: 'notées en quelques secondes', count: { from: 0, to: 1847, decimals: 0, prefix: '', suffix: ' kcal' } },
        { value: '148 g', label: 'de protéines', count: { from: 0, to: 148, decimals: 0, prefix: '', suffix: ' g' } },
      ],
    }),
    coachScene(),
    outroScene(),
  ]
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"/>${FONT}
<style>${css({ ...format, vertical })}${extraCss(vertical)}</style></head><body>
${scenes.join('\n')}
<script>
  const animations = document.getAnimations()
  const counters = [...document.querySelectorAll('[data-count]')].map((el) => ({ el, ...JSON.parse(el.dataset.count) }))
  const pulsers = [...document.querySelectorAll('[data-beat]')].map((el) => ({ el, amount: Number(el.dataset.beat), base: el.style.transform || '' }))
  const BEAT = ${BEAT}, DROP = ${T.answer}, LAST_BEAT = ${T.cta}
  const format = (value, decimals) =>
    value.toLocaleString('fr-FR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).replace(/\\u202f/g, ' ')
  window.__seek = (seconds) => {
    for (const animation of animations) animation.currentTime = seconds * 1000
    for (const counter of counters) {
      const progress = Math.min(1, Math.max(0, (seconds - counter.start) / counter.duration))
      const eased = 1 - Math.pow(1 - progress, 3)
      counter.el.textContent = counter.prefix + format(counter.from + (counter.to - counter.from) * eased, counter.decimals) + counter.suffix
    }
    const sinceBeat = seconds < DROP ? Infinity : seconds - Math.min(LAST_BEAT, DROP + Math.floor((seconds - DROP) / BEAT) * BEAT)
    for (const pulser of pulsers) {
      pulser.el.style.scale = String(1 + pulser.amount * Math.exp(-sinceBeat * 9))
    }
  }
</script></body></html>`
}

async function captureShots(browser) {
  const page = await browser.newPage({ deviceScaleFactor: 2 })
  const goalA = await shootHtml(page, goalScreenHtml({ lost: 1.0 }))
  const goalTap = await tapPoint(page)
  const goalB = await shootHtml(page, goalScreenHtml({ lost: 1.5 }))
  const dietA = await shootHtml(page, dietScreenHtml({ empty: true }))
  const dietTap = await tapPoint(page)
  const dietB = await shootHtml(page, dietScreenHtml())
  await page.close()
  return { goalA, goalB, goalTap, dietA, dietB, dietTap }
}

async function openVideoPage(browser, format, shots) {
  const page = await browser.newPage({ deviceScaleFactor: 1, viewport: { width: format.width, height: format.height } })
  await page.setContent(videoHtml(format, shots), { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  return page
}

async function renderVideo(browser, name, shots) {
  const format = FORMATS[name]
  const page = await openVideoPage(browser, format, shots)
  const outFile = path.join(OUT, format.file)
  const ffmpeg = spawn(
    process.env.FFMPEG ?? 'ffmpeg',
    ['-y', '-loglevel', 'error',
      '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
      '-i', MUSIC_FILE, '-map', '0:v', '-map', '1:a',
      '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
      '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '17',
      '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', outFile],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  )
  const frameCount = Math.round(T.end * FPS)
  for (let frame = 0; frame < frameCount; frame += 1) {
    await page.evaluate((seconds) => window.__seek(seconds), frame / FPS)
    const jpeg = await page.screenshot({ type: 'jpeg', quality: 96 })
    if (!ffmpeg.stdin.write(jpeg)) await once(ffmpeg.stdin, 'drain')
    if (frame % 240 === 0) console.log(`${name}: ${frame}/${frameCount}`)
  }
  ffmpeg.stdin.end()
  const [code] = await once(ffmpeg, 'close')
  await page.close()
  if (code !== 0) throw new Error(`ffmpeg exited with code ${code}`)
  console.log('wrote', path.relative(ROOT, outFile))
}

async function renderStills(browser, name, shots, times) {
  const page = await openVideoPage(browser, FORMATS[name], shots)
  for (const seconds of times) {
    await page.evaluate((value) => window.__seek(value), seconds)
    await page.screenshot({ path: path.join(OUT, `_still-perte-${name}-${seconds.toFixed(2)}.png`), type: 'png' })
  }
  await page.close()
}

async function main() {
  const args = process.argv.slice(2)
  const stills = args.find((arg) => arg.startsWith('--frames='))?.slice(9).split(',').map(Number)
  const names = args.filter((arg) => arg in FORMATS)
  const formats = names.length > 0 ? names : Object.keys(FORMATS)

  await mkdir(OUT, { recursive: true })
  if (!stills) {
    await writeFile(MUSIC_FILE, synthesizeMusic({ duration: T.end, drop: T.answer, hits: SCENE_HITS, finalHit: T.cta }))
    console.log('wrote', path.relative(ROOT, MUSIC_FILE))
  }
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
  try {
    const shots = await captureShots(browser)
    for (const name of formats) {
      if (stills) await renderStills(browser, name, shots, stills)
      else await renderVideo(browser, name, shots)
    }
  } finally {
    await browser.close()
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
