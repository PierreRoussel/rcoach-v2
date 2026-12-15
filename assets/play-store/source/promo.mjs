/**
 * Écrans promo Play Store (stats corps, surcharge, amis) — Obsidienne / Crème.
 * Chaque générateur prend une palette (`PALETTES.dark` par défaut).
 */
import { readFile } from 'node:fs/promises'
import path from 'node:path'

/** Tokens `src/design-system/themes/sports-candy.css` (sombre / clair). */
export const PALETTES = {
  dark: {
    bg: '#1E232C',
    surface: '#272D38',
    surface2: '#313846',
    line: '#404858',
    lineStrong: '#8791A3',
    text: '#F3EFE8',
    text2: '#CCC8BF',
    text3: '#B5B1A9',
    /** Texte accent (eyebrow, onglet actif). */
    accent: '#D8B26E',
    ctaBg: '#D8B26E',
    ctaFg: '#1E232C',
    sage: '#8DBFA3',
    silhouette: '#3A4250',
    creamMark: '#F3EFE8',
  },
  light: {
    bg: '#F2ECDF',
    surface: '#FFFEFB',
    surface2: '#EBE3D2',
    line: '#DCD2BC',
    lineStrong: '#8C8574',
    text: '#1A1B1F',
    text2: '#4C4942',
    text3: '#5C5850',
    accent: '#6F5423',
    ctaBg: '#D8B26E',
    ctaFg: '#1A1B1F',
    sage: '#397059',
    silhouette: '#F1EBDF',
    creamMark: '#1A1B1F',
  },
}

const COLORS = PALETTES.dark

/** Intensités démo pour heatmap (clés stats). */
const DEMO_INTENSITIES = {
  chest: 0.92,
  shoulders: 0.78,
  biceps: 0.55,
  triceps: 0.48,
  back: 0.88,
  abs: 0.35,
  legs: 0.62,
  glutes: 0.7,
  forearms: 0.28,
  calves: 0.4,
}

const SVG_MUSCLE_TO_KEY = {
  chest: 'chest',
  abdominals: 'abs',
  obliques: 'abs',
  shoulders: 'shoulders',
  traps: 'shoulders',
  biceps: 'biceps',
  triceps: 'triceps',
  'upper-back': 'back',
  lats: 'back',
  'middle-back': 'back',
  glutes: 'glutes',
  quadriceps: 'legs',
  hamstrings: 'legs',
  forearms: 'forearms',
  calves: 'calves',
}

function hexToRgb(hex) {
  const n = Number.parseInt(hex.replace('#', ''), 16)
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff]
}

function hexToRgbFromMix(rgb) {
  return rgb.slice(4, -1).split(',').map(Number)
}

/** Approximates color-mix(accent, surface2) — même rampe que `muscle-region-map.ts`. */
function accentMix(alpha, colors = COLORS) {
  const a = Math.min(1, Math.max(0, alpha))
  const mix = 0.14 + a * 0.76
  const [ar, ag, ab] = hexToRgb(colors.accent)
  const [br, bg, bb] = hexToRgb(colors.surface2)
  const hex = (c1, c2) => Math.round(c1 * mix + c2 * (1 - mix))
  return `rgb(${hex(ar, br)},${hex(ag, bg)},${hex(ab, bb)})`
}

export async function loadHumanBodySvg(rootDir) {
  const srcPath = path.join(rootDir, 'src/components/stats/human-body/HumanBodySvg.tsx')
  const src = await readFile(srcPath, 'utf8')
  const start = src.indexOf('<svg')
  const end = src.lastIndexOf('</svg>')
  if (start < 0 || end < 0) throw new Error('HumanBodySvg markup introuvable')
  let svg = src.slice(start, end + 6)
  svg = svg
    .replace(/\s+ref=\{svgRef\}/, '')
    .replace(/viewBox=\{VIEWBOX_BY_SIDE\[side\]\}/, 'viewBox="0 0 500 600"')
    .replace(/preserveAspectRatio=\{`xMidYMid \$\{fit\}`\}/, 'preserveAspectRatio="xMidYMid meet"')
    .replace(/className=\{cn\([^)]*\)\}/, 'class="human-body-svg"')
    .replace(/\s+aria-label=\{[^}]+\}/, '')
    .replace(/\s+role="img"/, '')
    .replace(/className="/g, 'class="')
    .replace(/fillOpacity=/g, 'fill-opacity=')
    .replace(/\{\/\*[\s\S]*?\*\//g, '')
  return svg
}

function shellCss(COLORS) {
  return `
  *{box-sizing:border-box;margin:0}
  body{
    width:390px;height:844px;overflow:hidden;
    background:${COLORS.bg};color:${COLORS.text};
    font-family:'Hanken Grotesk',system-ui,sans-serif;
    font-variant-numeric:tabular-nums;
  }
  .page{padding:20px;display:flex;flex-direction:column;gap:16px;height:100%}
  .eyebrow{font-size:12px;font-weight:600;letter-spacing:0.12em;color:${COLORS.accent}}
  .h1{font-size:28px;font-weight:700;line-height:1.15;letter-spacing:-0.01em}
  .sub{font-size:14px;color:${COLORS.text2};line-height:1.45}
  .card{background:${COLORS.surface};border-radius:20px;padding:20px}
  .card-tight{background:${COLORS.surface};border-radius:20px;padding:16px 20px}
  .pill{
    display:inline-flex;align-items:center;gap:6px;
    padding:6px 12px;border-radius:12px;font-size:12px;font-weight:600;
    background:${COLORS.surface2};color:${COLORS.accent};
  }
  .pill-sage{background:color-mix(in srgb, ${COLORS.sage} 14%, transparent);color:${COLORS.sage}}
  .cta{
    width:100%;min-height:56px;border:0;border-radius:28px;
    background:${COLORS.ctaBg};color:${COLORS.ctaFg};
    font-size:16px;font-weight:700;
    display:flex;align-items:center;justify-content:center;gap:8px;
  }
  .tonal{
    min-height:44px;padding:0 16px;border:0;border-radius:22px;
    background:${COLORS.surface2};color:${COLORS.text};
    font-size:14px;font-weight:700;
  }
  .nav{
    margin-top:auto;height:84px;border-top:1px solid ${COLORS.line};
    display:grid;grid-template-columns:repeat(4,1fr);align-items:center;
    padding:0 8px;background:${COLORS.bg};
  }
  .nav span{
    display:flex;flex-direction:column;align-items:center;gap:4px;
    font-size:12px;font-weight:600;color:${COLORS.text3};
  }
  .nav .on{color:${COLORS.accent};font-weight:700}
  .nav .on .dot{
    background:${COLORS.surface2};border-radius:16px;padding:6px 14px;
  }
  `
}

function bottomNav(active) {
  const items = [
    ['Home', 'home'],
    ['Séances', 'sessions'],
    ['Diète', 'diet'],
    ['Profil', 'profile'],
  ]
  return `<div class="nav">${items
    .map(([label, key]) => {
      const on = key === active
      return `<span class="${on ? 'on' : ''}"><span class="dot">${on ? '●' : '○'}</span>${label}</span>`
    })
    .join('')}</div>`
}

export function promoStatsBodyHtml(bodySvg, COLORS = PALETTES.dark) {
  const intensitiesJson = JSON.stringify(DEMO_INTENSITIES)
  const mapJson = JSON.stringify(SVG_MUSCLE_TO_KEY)
  return `<!doctype html>
<html lang="fr"><head>
<meta charset="utf-8"/>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@600;700&display=swap"/>
<style>
${shellCss(COLORS)}
.human-body-heatmap{--silhouette:${COLORS.silhouette};--outline:${COLORS.lineStrong}}
.human-body-heatmap .human-body-svg{display:block;width:100%;height:auto}
.human-body-heatmap .human-body-svg #body-back > path,
.human-body-heatmap .human-body-svg #body-front > path{fill:var(--silhouette)}
.human-body-heatmap .human-body-svg #outline-back path,
.human-body-heatmap .human-body-svg #outline-front path{stroke:var(--outline);fill:none}
.labels{display:grid;grid-template-columns:1fr 1fr;margin-bottom:6px}
.labels span{text-align:center;font-size:12px;font-weight:600;letter-spacing:0.12em;color:${COLORS.text2};text-transform:uppercase}
.figure{width:100%;aspect-ratio:500/600;overflow:hidden}
.stats-row{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px}
.stat{background:${COLORS.surface2};border-radius:16px;padding:12px}
.stat .n{font-size:20px;font-weight:700}
.stat .l{font-size:12px;color:${COLORS.text2};margin-top:2px}
</style>
</head>
<body>
<div class="page">
  <div>
    <div class="eyebrow">STATS AVANCÉES</div>
    <h1 class="h1" style="margin-top:8px">Carte musculaire</h1>
    <p class="sub" style="margin-top:6px">Visualisez où vous avez le plus progressé sur la période.</p>
  </div>
  <div class="card human-body-heatmap" style="padding:16px">
    <div class="labels"><span>Face</span><span>Dos</span></div>
    <div class="figure" id="figure">${bodySvg}</div>
    <div class="stats-row">
      <div class="stat"><div class="n">+12 %</div><div class="l">Volume 4 sem.</div></div>
      <div class="stat"><div class="n">8 PR</div><div class="l">Records période</div></div>
    </div>
  </div>
  ${bottomNav('sessions')}
</div>
<script>
(() => {
  const intensities = ${intensitiesJson};
  const map = ${mapJson};
  // accentMix(a) est linéaire en a : interpolation entre a=0 et a=1.
  const base = ${JSON.stringify(hexToRgbFromMix(accentMix(0, COLORS)))};
  const fill = ${JSON.stringify(hexToRgbFromMix(accentMix(1, COLORS)))};
  const mix = (a) => {
    const t = Math.min(1, Math.max(0, a));
    const c = base.map((v, i) => Math.round(v + (fill[i] - v) * t));
    return 'rgb(' + c.join(',') + ')';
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
</body></html>`
}

export function promoOverloadHtml(COLORS = PALETTES.dark) {
  return `<!doctype html>
<html lang="fr"><head>
<meta charset="utf-8"/>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@600;700&display=swap"/>
<style>
${shellCss(COLORS)}
.hint{
  margin-top:12px;padding:14px 16px;border-radius:16px;
  background:color-mix(in srgb, ${COLORS.ctaBg} 14%, transparent);
  display:flex;flex-direction:column;gap:10px;
}
.hint .msg{font-size:14px;font-weight:600;line-height:1.4}
.hint .meta{font-size:12px;color:${COLORS.text2}}
.actions{display:flex;gap:8px;flex-wrap:wrap}
.actions .tonal{min-height:40px;font-size:13px}
.row-head{display:flex;align-items:center;justify-content:space-between;gap:12px}
.badge{font-size:12px;font-weight:600;color:${COLORS.sage}}
.set-grid{display:grid;grid-template-columns:32px 1fr 1fr 1fr;gap:8px;margin-top:12px;font-size:13px;color:${COLORS.text2}}
.set-grid .h{font-weight:600;font-size:12px}
.set-grid .v{font-size:16px;font-weight:700;color:${COLORS.text}}
</style>
</head>
<body>
<div class="page">
  <div class="row-head">
    <div>
      <div class="eyebrow">SÉANCE</div>
      <h1 class="h1" style="margin-top:8px">Développé couché</h1>
      <p class="sub" style="margin-top:6px">Série 3 · travail</p>
    </div>
    <span class="badge">● En cours</span>
  </div>

  <div class="card">
    <div class="pill">Surcharge progressive</div>
    <p class="sub" style="margin-top:12px">RCoach lit votre dernière séance et propose automatiquement la prochaine charge.</p>
    <div class="hint">
      <div class="meta">Séance précédente · 4 mars · 80 kg × 8</div>
      <div class="msg">Viser 82,5 kg × 6 à 8 reps</div>
      <div class="actions">
        <button class="cta" style="min-height:48px;border-radius:24px;font-size:14px;flex:1">Appliquer</button>
        <button class="tonal">Ajuster</button>
      </div>
      <div class="meta">Appliqué aux séries de travail uniquement.</div>
    </div>
    <div class="set-grid">
      <div class="h">#</div><div class="h">Kg</div><div class="h">Reps</div><div class="h">RPE</div>
      <div class="v">1</div><div class="v">82,5</div><div class="v">8</div><div class="v">7</div>
      <div class="v">2</div><div class="v">82,5</div><div class="v">7</div><div class="v">8</div>
      <div class="v" style="color:${COLORS.accent}">3</div><div class="v" style="color:${COLORS.accent}">82,5</div><div class="v" style="color:${COLORS.accent}">—</div><div class="v" style="color:${COLORS.accent}">—</div>
    </div>
  </div>

  <div class="card-tight">
    <div style="font-size:16px;font-weight:700">Pourquoi c’est utile</div>
    <p class="sub" style="margin-top:6px">Plus besoin de calculer : la suggestion s’affiche au moment de logger la série.</p>
  </div>
  ${bottomNav('sessions')}
</div>
</body></html>`
}

export function promoFriendsHtml(COLORS = PALETTES.dark) {
  const friends = [
    { initial: 'L', name: 'Léa', streak: '12 sem.', emoji: '🔥', status: 'Envoyé' },
    { initial: 'M', name: 'Marc', streak: '7 sem.', emoji: '💪', status: 'Lu' },
    { initial: 'A', name: 'Amina', streak: '4 sem.', emoji: '👏', status: 'Encourager' },
  ]
  const rows = friends
    .map(
      (f) => `
    <div class="friend">
      <div class="av">${f.initial}</div>
      <div class="meta">
        <div class="name">${f.name}</div>
        <div class="streak">Streak sport · ${f.streak}</div>
      </div>
      <button class="emo ${f.status === 'Encourager' ? 'ready' : ''}" type="button">
        <span class="face">${f.emoji}</span>
        <span class="lbl">${f.status}</span>
      </button>
    </div>`,
    )
    .join('')

  return `<!doctype html>
<html lang="fr"><head>
<meta charset="utf-8"/>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@600;700&display=swap"/>
<style>
${shellCss(COLORS)}
.friend{
  display:flex;align-items:center;gap:12px;
  background:${COLORS.surface};border-radius:20px;padding:16px;
}
.av{
  width:44px;height:44px;border-radius:50%;background:${COLORS.surface2};
  color:${COLORS.accent};font-weight:700;font-size:16px;
  display:flex;align-items:center;justify-content:center;flex:none;
}
.meta{flex:1;min-width:0}
.name{font-size:16px;font-weight:700}
.streak{font-size:13px;color:${COLORS.text2};margin-top:2px}
.emo{
  border:0;border-radius:16px;background:${COLORS.surface2};
  min-height:48px;padding:6px 12px;display:flex;flex-direction:column;
  align-items:center;justify-content:center;gap:2px;min-width:72px;
}
.emo.ready{background:${COLORS.ctaBg};color:${COLORS.ctaFg}}
.emo .face{font-size:20px;line-height:1}
.emo .lbl{font-size:11px;font-weight:600}
.emo.ready .lbl{color:${COLORS.ctaFg}}
.banner{
  background:${COLORS.surface};border-radius:20px;padding:20px;
  display:flex;flex-direction:column;gap:10px;
}
.toast{
  background:${COLORS.surface2};border:1px solid ${COLORS.lineStrong};border-radius:16px;
  padding:12px 14px;font-size:13px;color:${COLORS.text2};
}
</style>
</head>
<body>
<div class="page">
  <div>
    <div class="eyebrow">AMIS</div>
    <h1 class="h1" style="margin-top:8px">Encouragez votre cercle</h1>
    <p class="sub" style="margin-top:6px">Streaks partagés et emojis de motivation en un tap.</p>
  </div>

  <div class="banner">
    <div class="pill pill-sage">Nouveau</div>
    <div style="font-size:16px;font-weight:700">Léa a validé sa séance</div>
    <p class="sub">Envoyez-lui un encouragement pour garder le rythme ensemble.</p>
    <button class="cta" style="min-height:48px;border-radius:24px;font-size:14px">Envoyer 🔥</button>
  </div>

  <div style="display:flex;flex-direction:column;gap:12px">
    ${rows}
  </div>

  <div class="toast" role="status">Marc a lu votre encouragement · il y a 2 min</div>
  ${bottomNav('profile')}
</div>
</body></html>`
}

export { COLORS as PROMO_COLORS, accentMix }
