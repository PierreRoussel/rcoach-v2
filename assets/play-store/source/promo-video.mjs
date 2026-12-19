/**
 * Vidéo promo RCoach — animation rendue image par image, musique synthétisée, encodage MP4.
 * Usage :
 *   node assets/play-store/source/promo-video.mjs            # paysage + vertical
 *   node assets/play-store/source/promo-video.mjs landscape  # 1920 × 1080 (Play / YouTube)
 *   node assets/play-store/source/promo-video.mjs vertical   # 1080 × 1920 (Shorts / Reels / TikTok)
 *   node assets/play-store/source/promo-video.mjs --frames=3.2,6.5   # images fixes de contrôle (PNG)
 * Sortie : assets/play-store/video/
 *
 * Prérequis : Playwright (Chromium) et `ffmpeg` dans le PATH (ou variable FFMPEG).
 * Montage calé sur la musique (120 BPM, `promo-music.mjs`) : chaque coupe tombe sur un temps fort.
 * Toutes les animations CSS sont en pause et positionnées à la main (`currentTime`) :
 * le rendu est déterministe, sans dépendre de la vitesse de la machine.
 * Écrans de démonstration (mêmes sources que les captures Play).
 */
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { BEAT, synthesizeMusic } from './promo-music.mjs'
import { loadHumanBodySvg, promoOverloadHtml, promoStatsBodyHtml } from './promo.mjs'
import {
  ARC_SVG,
  BACKDROPS,
  C,
  FONT,
  ROOT,
  dataUrl,
  dietScreenHtml,
  shootHtml,
  tapPoint,
  workoutScreenHtml,
} from './store-screens.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const OUT = path.resolve(__dirname, '../video')
const MUSIC_FILE = path.join(OUT, 'rcoach-promo-music.wav')
const FPS = 60

const FORMATS = {
  landscape: { width: 1920, height: 1080, file: 'rcoach-promo-1920x1080.mp4' },
  vertical: { width: 1080, height: 1920, file: 'rcoach-shorts-1080x1920.mp4' },
}

/** Début de chaque scène (secondes) — multiples d’une mesure (2 s à 120 BPM). */
const T = { intro: 0, workout: 2, overload: 6, diet: 10, stats: 14, outro: 18, cta: 20, end: 22 }
const SCENE_HITS = [T.workout, T.overload, T.diet, T.stats, T.outro]

const SNAP = 'cubic-bezier(.16,1,.3,1)'
const SPRING = 'cubic-bezier(.3,1.75,.45,1)'

/** Monogramme officiel (C jauge + R) — même géométrie que `assets/brand/icon/`. */
export function brandMark({ track, gauge, r, drawAt }) {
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

/** Mots révélés un par un, chacun derrière un masque. `*ligne*` = ligne en couleur d’accent. */
export function kineticTitle(title, { start, accent, stagger = 0.06 }) {
  let index = 0
  return title
    .split('\n')
    .map((rawLine) => {
      const highlighted = rawLine.startsWith('*')
      const words = rawLine.replaceAll('*', '').split(' ')
      const html = words
        .map((word) => {
          const delay = (start + index * stagger).toFixed(2)
          index += 1
          return `<span class="w"><span style="animation-delay:${delay}s">${word}</span></span>`
        })
        .join(' ')
      return `<div${highlighted ? ` style="color:${accent}"` : ''}>${html}</div>`
    })
    .join('')
}

export function burst(color, delay) {
  const dots = Array.from({ length: 10 }, (_, i) => `<i style="--a:${i * 36 + 8}deg"></i>`).join('')
  return `<div class="burst" style="color:${color};--d:${delay.toFixed(2)}s">${dots}</div>`
}

export function css({ width, height, vertical }) {
  // Géométrie par format : bloc de texte, téléphone.
  const g = vertical
    ? { copyLeft: 60, copyTop: 250, copyWidth: 960, align: 'center', title: 98,
        phoneW: 760, phoneLeft: 160, phoneTop: 650, tilt: -3 }
    : { copyLeft: 130, copyTop: 300, copyWidth: 940, align: 'left', title: 102,
        phoneW: 540, phoneLeft: 1250, phoneTop: 86, tilt: 4 }
  const phoneH = Math.round((g.phoneW - 28) * (844 / 390) + 28)
  return `
  *{box-sizing:border-box;margin:0}
  body{width:${width}px;height:${height}px;overflow:hidden;position:relative;background:${C.bg};
    font-family:'Hanken Grotesk',system-ui,sans-serif;font-variant-numeric:tabular-nums}
  *,*::before,*::after{animation-play-state:paused !important;animation-fill-mode:both !important}

  /* Transition : une bande de couleur balaie l’écran, la scène suit 70 ms derrière. */
  .flash,.scene{position:absolute;inset:0;overflow:hidden;animation:wipe .46s cubic-bezier(.7,0,.2,1)}
  @keyframes wipe{from{clip-path:circle(0% at var(--ox,50%) var(--oy,100%))}to{clip-path:circle(150% at var(--ox,50%) var(--oy,100%))}}
  .stage{position:absolute;inset:0;animation:exit .3s cubic-bezier(.6,0,.9,.4)}
  @keyframes exit{to{transform:scale(.9) translateY(-50px);opacity:0}}

  .beat{position:absolute;left:${vertical ? 540 : 1520}px;top:${vertical ? 1250 : 620}px;width:0;height:0}
  .arc{position:absolute;left:-850px;top:-850px;width:1700px;height:1700px;opacity:.14;animation:spin 5s linear}
  @keyframes spin{from{transform:rotate(-70deg)}to{transform:rotate(60deg)}}

  .copy{position:absolute;left:${g.copyLeft}px;top:${g.copyTop}px;width:${g.copyWidth}px;text-align:${g.align}}
  .tag{display:inline-block;padding:13px 28px;border-radius:999px;font-size:26px;font-weight:700;letter-spacing:.14em;
    animation:pop .45s ${SPRING}}
  .title{margin-top:34px;font-size:${g.title}px;font-weight:800;line-height:1.04;letter-spacing:-.035em}
  .w{display:inline-block;overflow:hidden;vertical-align:top;padding:.08em .02em .16em;margin:-.08em -.02em -.16em}
  .w > span{display:inline-block;animation:word .5s ${SNAP}}
  @keyframes word{from{transform:translateY(118%) rotate(7deg)}to{transform:none}}

  .phone-in{position:absolute;left:${g.phoneLeft}px;top:${g.phoneTop}px;width:${g.phoneW}px;height:${phoneH}px;
    animation:phone-in .8s linear}
  @keyframes phone-in{
    0%{transform:translateY(${height}px) rotate(${g.tilt * 5}deg) scale(.82);animation-timing-function:cubic-bezier(.2,.8,.3,1)}
    58%{transform:translateY(-34px) rotate(${g.tilt * 0.5}deg) scale(1.03);animation-timing-function:cubic-bezier(.4,0,.5,1)}
    80%{transform:translateY(8px) rotate(${g.tilt * 1.15}deg) scale(.995);animation-timing-function:ease-out}
    100%{transform:rotate(${g.tilt}deg)}}
  .phone-drift{width:100%;height:100%;animation:drift 4s linear}
  @keyframes drift{from{transform:translateY(28px) scale(1)}to{transform:translateY(-34px) scale(1.075)}}
  .phone-punch{width:100%;height:100%;animation:punch .38s ease-out}
  @keyframes punch{0%{transform:scale(1)}28%{transform:scale(1.055) rotate(-1.2deg)}100%{transform:none}}
  .bezel{width:100%;height:100%;border-radius:${Math.round(g.phoneW * 0.1)}px;padding:14px;background:#0F1319}
  .screen{position:relative;width:100%;height:100%;border-radius:${Math.round(g.phoneW * 0.08)}px;overflow:hidden;background:${C.bg}}
  .screen img{position:absolute;inset:0;width:100%;height:100%;display:block}
  .screen img.b{animation:swap .22s ease-out}
  @keyframes swap{from{opacity:0}to{opacity:1}}
  .tap{position:absolute;width:24%;aspect-ratio:1;margin:-12% 0 0 -12%;border-radius:50%;
    background:${C.accent};animation:tap .5s ease-out}
  @keyframes tap{0%{opacity:0;transform:scale(.15)}30%{opacity:.6;transform:scale(.75)}100%{opacity:0;transform:scale(1.6)}}

  .chip{position:absolute;padding:26px 36px;border-radius:36px;text-align:left;animation:pop .5s ${SPRING}}
  .chip b{display:block;font-size:68px;font-weight:800;letter-spacing:-.03em;line-height:1;white-space:nowrap}
  .chip span{display:block;margin-top:8px;font-size:28px;font-weight:700;opacity:.82;white-space:nowrap}
  .chip.small{padding:20px 28px;border-radius:30px}
  .chip.small b{font-size:50px}
  .chip.small span{font-size:24px}
  @keyframes pop{from{opacity:0;transform:scale(.2) rotate(-14deg)}to{opacity:1;transform:rotate(var(--tilt,0deg))}}
  .burst{position:absolute;left:50%;top:50%;width:0;height:0}
  .burst i{position:absolute;left:-9px;top:-9px;width:18px;height:18px;border-radius:50%;background:currentColor;
    animation:burst .6s cubic-bezier(.1,.7,.3,1);animation-delay:var(--d)}
  @keyframes burst{0%{opacity:0;transform:rotate(var(--a)) translateX(60px) scale(1.2)}
    4%{opacity:1;transform:rotate(var(--a)) translateX(70px) scale(1.2)}
    to{opacity:0;transform:rotate(var(--a)) translateX(300px) scale(.15)}}

  /* Intro / outro */
  .center{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 70px}
  .brand{display:flex;align-items:center;gap:${vertical ? 26 : 30}px}
  .mark{width:${vertical ? 190 : 210}px;height:auto}
  .draw{stroke-dasharray:1;animation:draw .42s cubic-bezier(.6,0,.2,1)}
  @keyframes draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
  .wordmark{font-size:${vertical ? 150 : 170}px;font-weight:800;letter-spacing:-.045em;line-height:1}
  .center .title{margin-top:${vertical ? 70 : 56}px;font-size:${vertical ? 92 : 104}px}
  .points{display:flex;flex-wrap:wrap;justify-content:center;gap:18px;margin-top:${vertical ? 64 : 52}px}
  .point{padding:18px 32px;border-radius:999px;font-size:${vertical ? 36 : 34}px;font-weight:700;animation:pop .45s ${SPRING}}
  .cta-beat{position:relative;margin-top:${vertical ? 80 : 60}px}
  .cta{padding:30px 56px;border-radius:999px;font-size:${vertical ? 46 : 44}px;font-weight:800;animation:pop .5s ${SPRING}}
  .url{margin-top:30px;font-size:${vertical ? 38 : 36}px;font-weight:700;animation:pop .45s ${SPRING}}
  `
}

/** Positions des pastilles (principale, secondaire) ; le côté alterne d’une scène à l’autre en vertical. */
function chipPositions(vertical, flip) {
  if (!vertical) return ['left:1050px;top:690px;--tilt:-3deg', 'right:30px;top:150px;--tilt:4deg']
  return flip
    ? ['left:30px;top:1500px;--tilt:-3deg', 'right:30px;top:1090px;--tilt:4deg']
    : ['right:30px;top:1500px;--tilt:3deg', 'left:30px;top:1090px;--tilt:-4deg']
}

/**
 * Scène « fonctionnalité » (4 s = 2 mesures). Temps relatifs au début :
 * tap puis état B sur le 3ᵉ temps, pastilles sur les temps suivants, sortie juste avant la coupe.
 */
export function featureScene({ start, end, backdrop, tag, title, shotA, shotB, tap, chips, origin, vertical, flip }) {
  const b = BACKDROPS[backdrop]
  const at = (seconds) => `animation-delay:${(start + seconds).toFixed(2)}s`
  const swapAt = 3 * BEAT
  const firstChipAt = shotB ? 4 * BEAT : 3 * BEAT
  const positions = chipPositions(vertical, flip)
  const chipsHtml = chips
    .map((chip, index) => {
      const time = firstChipAt + index * BEAT
      const counter = chip.count
        ? ` data-count='${JSON.stringify({ ...chip.count, start: start + time, duration: 0.5 })}'`
        : ''
      const colors = index === 0 ? `background:${b.chipBg};color:${b.chipFg}` : `background:${b.tagBg};color:${b.tagFg}`
      return `<div class="chip${index ? ' small' : ''}" style="${positions[index]};${colors};border:6px solid ${b.bg};${at(time)}">
        ${burst(index === 0 ? b.chipBg : b.tagBg, start + time)}<b${counter}>${chip.value}</b><span>${chip.label}</span></div>`
    })
    .join('')
  return `<div class="flash" style="background:${b.hi === '#FFFEFB' ? '#1A1B1F' : C.accent};--ox:${origin[0]};--oy:${origin[1]};${at(0)}"></div>
  <section class="scene" style="background:${b.bg};color:${b.text};--ox:${origin[0]};--oy:${origin[1]};${at(0.07)}">
    <div class="stage" style="animation-delay:${(end - 0.3).toFixed(2)}s">
      <div class="beat" data-beat="0.05">${ARC_SVG(b.arc).replace('class="arc"', `class="arc" style="${at(0)}"`)}</div>
      <div class="copy">
        <span class="tag" style="background:${b.tagBg};color:${b.tagFg};${at(0.2)}">${tag}</span>
        <div class="title">${kineticTitle(title, { start: start + 0.26, accent: b.hi })}</div>
      </div>
      <div class="phone-in" style="${at(0.22)}"><div class="phone-drift" style="${at(0.22)}">
        <div class="phone-punch" style="${at(shotB ? swapAt : firstChipAt)}"><div class="bezel"><div class="screen">
          <img src="${dataUrl(shotA)}" alt=""/>
          ${shotB ? `<img class="b" src="${dataUrl(shotB)}" alt="" style="${at(swapAt)}"/>` : ''}
          ${tap ? `<div class="tap" style="left:${(tap.x * 100).toFixed(2)}%;top:${(tap.y * 100).toFixed(2)}%;${at(swapAt - 0.25)}"></div>` : ''}
        </div></div></div>
      </div></div>
      ${chipsHtml}
    </div>
  </section>`
}

function introScene() {
  const b = BACKDROPS.dark
  return `<section class="scene" style="background:${b.bg};color:${b.text};animation:none">
    <div class="stage" style="animation-delay:${(T.workout - 0.28).toFixed(2)}s"><div class="center">
      <div class="brand">${brandMark({ track: C.text, gauge: C.accent, r: C.text, drawAt: 0.05 })}
        <div class="wordmark">${kineticTitle('rcoach', { start: 0.25, accent: b.text })}</div></div>
      <div class="title">${kineticTitle('Musculation + nutrition,\n*une seule app*', { start: 0.55, accent: b.hi, stagger: 0.09 })}</div>
    </div></div>
  </section>`
}

function outroScene() {
  const b = BACKDROPS.gold
  const at = (seconds) => `animation-delay:${seconds.toFixed(2)}s`
  const point = (label, time) =>
    `<div class="point" style="background:${b.chipBg};color:${b.chipFg};${at(time)}">${label}</div>`
  return `<div class="flash" style="background:#1A1B1F;--ox:50%;--oy:50%;${at(T.outro)}"></div>
  <section class="scene" style="background:${b.bg};color:${b.text};--ox:50%;--oy:50%;${at(T.outro + 0.07)}">
    <div class="center">
      <div class="brand">${brandMark({ track: b.text, gauge: b.text, r: b.text, drawAt: T.outro + 0.2 })}
        <div class="wordmark">${kineticTitle('rcoach', { start: T.outro + 0.3, accent: b.text })}</div></div>
      <div class="points">
        ${point('Gratuit pour démarrer', T.outro + 2 * BEAT)}${point('En français', T.outro + 2.5 * BEAT)}${point('Android · Web · Wear OS', T.outro + 3 * BEAT)}
      </div>
      <div class="cta-beat" data-beat="0.055">
        ${burst('#1A1B1F', T.cta)}
        <div class="cta" style="background:${b.hi};color:${b.text};${at(T.cta)}">▶&nbsp; Disponible sur Google Play</div>
      </div>
      <div class="url" style="${at(T.cta + BEAT)}">rcoach.fr</div>
    </div>
  </section>`
}

function videoHtml(format, shots) {
  const vertical = format.height > format.width
  const scenes = [
    introScene(),
    featureScene({
      start: T.workout, end: T.overload, backdrop: 'gold', vertical, flip: false, origin: ['85%', '100%'],
      tag: 'CARNET DE MUSCULATION', title: 'Chaque série notée\n*en 2 secondes*',
      shotA: shots.workoutA, shotB: shots.workoutB, tap: shots.workoutTap,
      chips: [
        { value: '1:23', label: 'repos chronométré' },
        { value: '3 420 kg', label: 'soulevés aujourd’hui', count: { from: 2800, to: 3420, decimals: 0, prefix: '', suffix: ' kg' } },
      ],
    }),
    featureScene({
      start: T.overload, end: T.diet, backdrop: 'dark', vertical, flip: true, origin: ['15%', '100%'],
      tag: 'SURCHARGE PROGRESSIVE', title: 'Sachez quand\n*monter vos charges*',
      shotA: shots.overload,
      chips: [
        { value: '+2,5 kg', label: 'suggérés automatiquement', count: { from: 0, to: 2.5, decimals: 1, prefix: '+', suffix: ' kg' } },
        { value: '82,5 kg', label: 'prochaine charge', count: { from: 80, to: 82.5, decimals: 1, prefix: '', suffix: ' kg' } },
      ],
    }),
    featureScene({
      start: T.diet, end: T.stats, backdrop: 'cream', vertical, flip: false, origin: ['85%', '0%'],
      tag: 'CALORIES & MACROS', title: 'Vos calories,\n*sans prise de tête*',
      shotA: shots.dietA, shotB: shots.dietB, tap: shots.dietTap,
      chips: [
        { value: '1 847 kcal', label: 'notées en quelques secondes', count: { from: 0, to: 1847, decimals: 0, prefix: '', suffix: ' kcal' } },
        { value: '148 g', label: 'de protéines', count: { from: 0, to: 148, decimals: 0, prefix: '', suffix: ' g' } },
      ],
    }),
    featureScene({
      start: T.stats, end: T.outro, backdrop: 'dark', vertical, flip: true, origin: ['15%', '0%'],
      tag: 'STATISTIQUES', title: 'Vos progrès,\n*muscle par muscle*',
      shotA: shots.stats,
      chips: [
        { value: '+12 %', label: 'de volume en 4 semaines', count: { from: 0, to: 12, decimals: 0, prefix: '+', suffix: ' %' } },
        { value: '8 records', label: 'battus sur la période', count: { from: 0, to: 8, decimals: 0, prefix: '', suffix: ' records' } },
      ],
    }),
    outroScene(),
  ]
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"/>${FONT}
<style>${css({ ...format, vertical })}</style></head><body>
${scenes.join('\n')}
<script>
  const animations = document.getAnimations()
  const counters = [...document.querySelectorAll('[data-count]')].map((el) => ({ el, ...JSON.parse(el.dataset.count) }))
  const pulsers = [...document.querySelectorAll('[data-beat]')].map((el) => ({ el, amount: Number(el.dataset.beat) }))
  const BEAT = ${BEAT}, DROP = ${T.workout}, LAST_BEAT = ${T.cta}
  const format = (value, decimals) =>
    value.toLocaleString('fr-FR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).replace(/\\u202f/g, ' ')
  window.__seek = (seconds) => {
    for (const animation of animations) animation.currentTime = seconds * 1000
    for (const counter of counters) {
      const progress = Math.min(1, Math.max(0, (seconds - counter.start) / counter.duration))
      const eased = 1 - Math.pow(1 - progress, 3)
      counter.el.textContent = counter.prefix + format(counter.from + (counter.to - counter.from) * eased, counter.decimals) + counter.suffix
    }
    // Pulsation sur chaque temps de la musique (du drop jusqu’à l’accord final).
    const sinceBeat = seconds < DROP ? Infinity : seconds - Math.min(LAST_BEAT, DROP + Math.floor((seconds - DROP) / BEAT) * BEAT)
    for (const pulser of pulsers) {
      pulser.el.style.transform = 'scale(' + (1 + pulser.amount * Math.exp(-sinceBeat * 9)) + ')'
    }
  }
</script></body></html>`
}

async function captureShots(browser) {
  const page = await browser.newPage({ deviceScaleFactor: 2 })
  const bodySvg = await loadHumanBodySvg(ROOT)
  const workoutA = await shootHtml(page, workoutScreenHtml({ validated: 2 }))
  const workoutTap = await tapPoint(page)
  const workoutB = await shootHtml(page, workoutScreenHtml({ validated: 3 }))
  const dietA = await shootHtml(page, dietScreenHtml({ empty: true }))
  const dietTap = await tapPoint(page)
  const dietB = await shootHtml(page, dietScreenHtml())
  const overload = await shootHtml(page, promoOverloadHtml(C))
  const stats = await shootHtml(page, promoStatsBodyHtml(bodySvg, C))
  await page.close()
  return { workoutA, workoutB, workoutTap, dietA, dietB, dietTap, overload, stats }
}

async function openVideoPage(browser, format, shots) {
  const page = await browser.newPage({
    deviceScaleFactor: 1,
    viewport: { width: format.width, height: format.height },
  })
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
      '-i', MUSIC_FILE,
      '-map', '0:v', '-map', '1:a',
      // JPEG = plage complète ; conversion en plage TV (BT.709) pour un rendu fidèle sur YouTube / Instagram.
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
    await page.screenshot({ path: path.join(OUT, `_still-${name}-${seconds.toFixed(2)}.png`), type: 'png' })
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
    await writeFile(
      MUSIC_FILE,
      synthesizeMusic({ duration: T.end, drop: T.workout, hits: SCENE_HITS, finalHit: T.cta }),
    )
    console.log('wrote', path.relative(ROOT, MUSIC_FILE))
  }
  const browser = await chromium.launch()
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

// Exécuté seulement en direct : les autres vidéos importent ses briques (scènes, titres, styles).
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error)
    process.exit(1)
  })
}
