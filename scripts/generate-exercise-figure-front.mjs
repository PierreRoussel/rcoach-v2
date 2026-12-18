/**
 * Génère `src/lib/workout/exercise-figure/front-shapes.ts` à partir de la
 * silhouette de face de `HumanBodySvg` : la silhouette est découpée en segments
 * articulés (buste, bassin, bras, avant-bras, cuisse, jambe) exprimés dans le
 * repère de leur articulation, et les zones musculaires suivent leur segment.
 *
 *   node scripts/generate-exercise-figure-front.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs'

const SOURCE = 'src/components/stats/human-body/HumanBodySvg.tsx'
const TARGET = 'src/lib/workout/exercise-figure/front-shapes.ts'
/** Unités du SVG source → unités du modèle articulé (même échelle que le profil). */
const SCALE = 1.8

// ── Lecture du SVG source ──────────────────────────────────────────────────

const tsx = readFileSync(SOURCE, 'utf8')
const front = tsx.slice(tsx.indexOf('<g id="front">'), tsx.lastIndexOf('</svg>'))
/** @type {Record<string, string[]>} */
const groups = {}
{
  const re = /<g id="([^"]+)"[^>]*>|<\/g>|<path[^>]*?\sd="([^"]+)"[^>]*>/g
  const stack = []
  let m
  while ((m = re.exec(front))) {
    if (m[0] === '</g>') stack.pop()
    else if (m[2]) (groups[stack[1] ?? stack[0]] ??= []).push(m[2])
    else stack.push(m[1])
  }
}

/** Tracé absolu (M L H V C Z) → sous-tracés de segments [type, ...points]. */
function parse(d) {
  const tokens = d.match(/[MLHVCZ]|-?\d*\.?\d+(?:e-?\d+)?/g)
  const subs = []
  let cur = null
  let x = 0
  let y = 0
  let i = 0
  const num = () => Number(tokens[i++])
  let cmd = ''
  while (i < tokens.length) {
    if (/[MLHVCZ]/.test(tokens[i])) cmd = tokens[i++]
    if (cmd === 'Z') {
      cur = null
      continue
    }
    if (cmd === 'M') {
      x = num()
      y = num()
      cur = { start: [x, y], segs: [] }
      subs.push(cur)
      cmd = 'L'
    } else if (cmd === 'L') {
      x = num()
      y = num()
      cur.segs.push(['L', [x, y]])
    } else if (cmd === 'H') {
      x = num()
      cur.segs.push(['L', [x, y]])
    } else if (cmd === 'V') {
      y = num()
      cur.segs.push(['L', [x, y]])
    } else if (cmd === 'C') {
      const a = [num(), num()]
      const b = [num(), num()]
      x = num()
      y = num()
      cur.segs.push(['C', a, b, [x, y]])
    }
  }
  return subs
}

function flatten(sub, steps = 8) {
  const pts = [sub.start]
  let p = sub.start
  for (const s of sub.segs) {
    if (s[0] === 'L') pts.push(s[1])
    else {
      const [, a, b, c] = s
      for (let k = 1; k <= steps; k++) {
        const t = k / steps
        const u = 1 - t
        pts.push([
          u * u * u * p[0] + 3 * u * u * t * a[0] + 3 * u * t * t * b[0] + t * t * t * c[0],
          u * u * u * p[1] + 3 * u * u * t * a[1] + 3 * u * t * t * b[1] + t * t * t * c[1],
        ])
      }
    }
    p = s[s.length - 1]
  }
  return pts
}

// ── Géométrie ──────────────────────────────────────────────────────────────

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1]
const unit = (v) => {
  const n = Math.hypot(v[0], v[1])
  return [v[0] / n, v[1] / n]
}
const area = (poly) =>
  poly.reduce((s, p, i) => {
    const q = poly[(i + 1) % poly.length]
    return s + p[0] * q[1] - q[0] * p[1]
  }, 0) / 2
const centroid = (poly) => [
  poly.reduce((s, p) => s + p[0], 0) / poly.length,
  poly.reduce((s, p) => s + p[1], 0) / poly.length,
]

/** Demi-plan : garde les points où (p - a)·n >= 0 (Sutherland–Hodgman). */
function clip(poly, a, n) {
  const out = []
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]
    const q = poly[(i + 1) % poly.length]
    const dp = dot(sub(p, a), n)
    const dq = dot(sub(q, a), n)
    if (dp >= 0) out.push(p)
    if (dp >= 0 !== dq >= 0) {
      const t = dp / (dp - dq)
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t])
    }
  }
  return out
}
const neg = (n) => [-n[0], -n[1]]
/** Corde du polygone sur la droite (a, direction d) : extrémités de part et d'autre de a. */
function chord(poly, a, d) {
  const n = [-d[1], d[0]]
  let lo = -Infinity
  let hi = Infinity
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]
    const q = poly[(i + 1) % poly.length]
    const dp = dot(sub(p, a), n)
    const dq = dot(sub(q, a), n)
    if (dp >= 0 === dq >= 0) continue
    const t = dp / (dp - dq)
    const s = dot(sub([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], a), d)
    if (s < 0) lo = Math.max(lo, s)
    else hi = Math.min(hi, s)
  }
  return [lo, hi]
}
function inscribed(poly, c) {
  let best = Infinity
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]
    const q = poly[(i + 1) % poly.length]
    const e = sub(q, p)
    const t = Math.max(0, Math.min(1, dot(sub(c, p), e) / (dot(e, e) || 1)))
    best = Math.min(best, Math.hypot(c[0] - p[0] - e[0] * t, c[1] - p[1] - e[1] * t))
  }
  return best
}

// ── Découpe de la silhouette ───────────────────────────────────────────────

/** Contour stylisé : lissage gaussien du tracé fermé (doigts et orteils fondus, bosses adoucies). */
function smooth(poly, spacing, sigma) {
  const pts = []
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]
    const q = poly[(i + 1) % poly.length]
    const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / spacing))
    for (let j = 0; j < n; j++)
      pts.push([p[0] + ((q[0] - p[0]) * j) / n, p[1] + ((q[1] - p[1]) * j) / n])
  }
  const half = Math.ceil((sigma * 3) / spacing)
  const weights = []
  for (let j = -half; j <= half; j++)
    weights.push(Math.exp(-((j * spacing) ** 2) / (2 * sigma * sigma)))
  const total = weights.reduce((a, b) => a + b)
  return pts.map((_, i) => {
    let x = 0
    let y = 0
    for (let j = -half; j <= half; j++) {
      const p = pts[(i + j + pts.length) % pts.length]
      x += p[0] * weights[j + half]
      y += p[1] * weights[j + half]
    }
    return [x / total, y / total]
  })
}
/** Douglas–Peucker sur un tracé fermé. */
function simplify(poly, tolerance) {
  const keep = new Array(poly.length).fill(false)
  const walk = (a, b) => {
    let worst = 0
    let index = -1
    const e = sub(poly[b], poly[a])
    const len = Math.hypot(e[0], e[1]) || 1
    for (let i = a + 1; i < b; i++) {
      const v = sub(poly[i], poly[a])
      const dist = Math.abs(v[0] * e[1] - v[1] * e[0]) / len
      if (dist > worst) {
        worst = dist
        index = i
      }
    }
    if (worst > tolerance) {
      keep[index] = true
      walk(a, index)
      walk(index, b)
    }
  }
  const mid = Math.floor(poly.length / 2)
  keep[0] = keep[mid] = keep[poly.length - 1] = true
  walk(0, mid)
  walk(mid, poly.length - 1)
  return poly.filter((_, i) => keep[i])
}

const body = smooth(flatten(parse(groups['body-front'][0])[0]), 0.5, 1.5)
const xs = body.map((p) => p[0])
const cx = (Math.min(...xs) + Math.max(...xs)) / 2
const mirror = (p) => [2 * cx - p[0], p[1]]
const R = (dx, y) => [cx + dx, y]

// Repères relevés sur la silhouette (unités du SVG source), côté droit de l'écran.
const ARMPIT = R(43, 187)
const ARM_A = ARMPIT // découpe du bras : de l'aisselle…
const ARM_B = R(61.5, 338) // …à l'espace entre la main et la cuisse
const DELTOID_TOP = R(55, 130) // au-dessus de l'aisselle, la découpe remonte vers le deltoïde
const CROTCH = R(0, 305.5)
const HIP_OUT = R(42.6, 256)
const LUMBAR = R(0, 240)
const NECK = R(0, 110)
/** Tête un peu agrandie, comme sur la figure de profil. */
const HEAD_SCALE = 1.25
const HIP_MID = R(0, 273)
let shoulder = R(57, 158)
let elbow = R(71, 218)
let wrist = R(74.5, 292)
const grip = R(73, 317)
const hip = R(22, 273)
let knee = R(33, 401)
let ankle = R(38, 505)

const armDir = unit(sub(ARM_B, ARM_A))
const armOut = [armDir[1], -armDir[0]]
const hipDir = unit(sub(HIP_OUT, CROTCH))
const legSide = [-hipDir[1], hipDir[0]]
const legSideLeft = [-legSide[0], legSide[1]]
const mirrorN = (n) => [-n[0], n[1]]

const capDir = unit(sub(ARMPIT, DELTOID_TOP))
const capOut = [capDir[1], -capDir[0]]
const armR = clip(clip(body, ARM_A, armOut), ARMPIT, capOut)
/** Corps sans les bras : en dehors de l'une ou l'autre découpe, de chaque côté. */
const CUTS = [
  [ARM_A, armOut],
  [ARMPIT, capOut],
]
const noArmsParts = CUTS.flatMap(([a, n]) =>
  CUTS.map(([b, m]) => clip(clip(body, a, neg(n)), mirror(b), neg(mirrorN(m)))),
)
const legR = clip(clip(noArmsParts[0], CROTCH, legSide), R(0, 0), [1, 0])
const trunkOf = (poly) => clip(clip(poly, CROTCH, neg(legSide)), CROTCH, neg(legSideLeft))
const trunk = trunkOf(noArmsParts[0])

// Coude et genou recentrés sur la largeur réelle du membre.
const recentre = (poly, joint, axis) => {
  const d = [-axis[1], axis[0]]
  const [lo, hi] = chord(poly, joint, d)
  const mid = (lo + hi) / 2
  return { joint: [joint[0] + d[0] * mid, joint[1] + d[1] * mid], r: ((hi - lo) / 2) * 0.96 }
}
const upperAxis0 = unit(sub(elbow, shoulder))
const e = recentre(armR, elbow, upperAxis0)
elbow = e.joint
const thighAxis0 = unit(sub(knee, hip))
const k = recentre(legR, knee, thighAxis0)
knee = k.joint
const upperAxis = unit(sub(elbow, shoulder))
const thighAxis = unit(sub(knee, hip))
const foreAxis0 = unit(sub(wrist, elbow))
const w = recentre(armR, wrist, foreAxis0)
wrist = w.joint
const foreAxis = unit(sub(wrist, elbow))
const shankAxis0 = unit(sub(ankle, knee))
const a = recentre(legR, ankle, shankAxis0)
ankle = a.joint
const shankAxis = unit(sub(ankle, knee))
const waist = chord(trunk, LUMBAR, [1, 0])
const neckChord = chord(trunk, NECK, [1, 0])
const neckR = Math.min(-neckChord[0], neckChord[1]) * 0.96
const add = (p, v, k = 1) => [p[0] + v[0] * k, p[1] + v[1] * k]

const pieces = {
  chest: {
    poly: clip(clip(trunk, LUMBAR, [0, -1]), NECK, [0, 1]),
    more: noArmsParts
      .slice(1)
      .map((part) =>
        clip(clip(clip(trunkOf(part), LUMBAR, [0, -1]), NECK, [0, 1]), R(0, 200), [0, -1]),
      ),
    origin: LUMBAR,
    to: [LUMBAR[0], LUMBAR[1] + 1],
  },
  head: {
    poly: clip(trunk, NECK, [0, -1]),
    origin: NECK,
    to: [NECK[0], NECK[1] + 1],
    scale: HEAD_SCALE,
  },
  pelvis: { poly: clip(trunk, LUMBAR, [0, 1]), origin: HIP_MID, to: [HIP_MID[0], HIP_MID[1] + 1] },
  upper: { poly: clip(armR, elbow, neg(upperAxis)), origin: shoulder, to: elbow },
  fore: {
    poly: clip(clip(armR, elbow, upperAxis), wrist, neg(foreAxis)),
    origin: elbow,
    to: wrist,
  },
  hand: { poly: clip(armR, wrist, foreAxis), origin: wrist, to: add(wrist, foreAxis) },
  thigh: { poly: clip(legR, knee, neg(thighAxis)), origin: hip, to: knee },
  shank: {
    poly: clip(clip(legR, knee, thighAxis), ankle, neg(shankAxis)),
    origin: knee,
    to: ankle,
  },
  foot: { poly: clip(legR, ankle, shankAxis), origin: ankle, to: add(ankle, shankAxis) },
}
const waistR = Math.min(-waist[0], waist[1]) * 0.96
const caps = {
  chest: [
    [LUMBAR, waistR],
    [NECK, neckR],
    // Épaules : le contour reste rond quel que soit l'angle du bras.
    [shoulder, inscribed(body, shoulder) * 0.96],
    [mirror(shoulder), inscribed(body, shoulder) * 0.96],
  ],
  head: [[NECK, neckR]],
  pelvis: [[LUMBAR, waistR]],
  upper: [
    [shoulder, inscribed(body, shoulder) * 0.96],
    [elbow, e.r],
  ],
  fore: [
    [elbow, e.r],
    [wrist, w.r],
  ],
  hand: [[wrist, w.r]],
  thigh: [
    [hip, inscribed(body, hip) * 0.96],
    [knee, k.r],
  ],
  shank: [
    [knee, k.r],
    [ankle, a.r],
  ],
  foot: [[ankle, a.r]],
}

// ── Passage dans le repère de chaque articulation ──────────────────────────

const r1 = (n) => Math.round(n * 10) / 10
for (const piece of Object.values(pieces)) {
  const [dx, dy] = sub(piece.to, piece.origin)
  piece.rest = Math.atan2(dx, dy)
  piece.length = Math.hypot(dx, dy) * SCALE
  const c = Math.cos(piece.rest)
  const s = Math.sin(piece.rest)
  piece.local = (p) => {
    const [x, y] = sub(p, piece.origin)
    const z = SCALE * (piece.scale ?? 1)
    return [(x * c - y * s) * z, (x * s + y * c) * z]
  }
}
const pathOf = (pts) => `M ${pts.map((p) => `${r1(p[0])} ${r1(p[1])}`).join(' L ')} Z`
const circle = (c, r, clockwise) => {
  const pts = []
  for (let i = 0; i < 20; i++) {
    const a = ((clockwise ? i : -i) / 20) * 2 * Math.PI
    pts.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)])
  }
  return pts
}
const shapes = {}
const boxes = {}
for (const [name, piece] of Object.entries(pieces)) {
  const poly = simplify(piece.poly.map(piece.local), 0.35)
  const subs = [poly, ...(piece.more ?? []).map((extra) => simplify(extra.map(piece.local), 0.35))]
  for (const [c, r] of caps[name])
    subs.push(circle(piece.local(c), r * SCALE * (piece.scale ?? 1), area(poly) > 0))
  shapes[name] = subs.map(pathOf).join(' ')
  const all = subs.flat()
  boxes[name] = [
    Math.floor(Math.min(...all.map((p) => p[0]))),
    Math.floor(Math.min(...all.map((p) => p[1]))),
    Math.ceil(Math.max(...all.map((p) => p[0]))),
    Math.ceil(Math.max(...all.map((p) => p[1]))),
  ]
}

// ── Zones musculaires ──────────────────────────────────────────────────────

const segmentOf = (p) => {
  const side = p[0] >= cx ? p : mirror(p)
  if (dot(sub(side, ARM_A), armOut) >= 0 && dot(sub(side, ARMPIT), capOut) >= 0)
    return dot(sub(side, elbow), upperAxis) >= 0 ? 'fore' : 'upper'
  if (dot(sub(side, CROTCH), legSide) >= 0)
    return dot(sub(side, knee), thighAxis) >= 0 ? 'shank' : 'thigh'
  return p[1] <= LUMBAR[1] ? 'chest' : 'pelvis'
}
const MUSCLE_KEYS = {
  shoulders: 'deltoids',
  traps: 'traps',
  chest: 'pecs',
  abdominals: 'abs',
  obliques: 'obliques',
  biceps: 'biceps',
  forearms: 'forearms',
  quadriceps: 'quads',
  glutes: 'abductors',
  calves: 'calves',
}
const TRUNK = new Set(['chest', 'pelvis'])
const muscles = {}
for (const [group, key] of Object.entries(MUSCLE_KEYS)) {
  for (const d of groups[group] ?? []) {
    const subs = parse(d)
    // Formes pleines uniquement : les tracés à plusieurs sous-tracés sont des hachures.
    if (subs.length !== 1) continue
    const poly = flatten(subs[0], 4)
    if (Math.abs(area(poly)) < 6) continue
    const c = centroid(poly)
    const seg = segmentOf(c)
    // Membres : côté droit seulement (le gauche est un miroir).
    if (!TRUNK.has(seg) && c[0] < cx) continue
    const piece = pieces[seg]
    const pt = (p) => piece.local(p).map(r1).join(' ')
    const local =
      `M ${pt(subs[0].start)} ` +
      subs[0].segs
        .map((s) => (s[0] === 'L' ? `L ${pt(s[1])}` : `C ${pt(s[1])} ${pt(s[2])} ${pt(s[3])}`))
        .join(' ') +
      ' Z'
    // Adducteurs : faisceaux internes de la cuisse.
    const name = key === 'quads' && piece.local(c)[0] < -8 ? 'adductors' : key
    ;(muscles[name] ??= []).push({ seg, d: local })
    // Moyen fessier : rangé avec les obliques dans le SVG source, abducteur de la hanche.
    if (key === 'obliques' && seg === 'pelvis') (muscles.abductors ??= []).push({ seg, d: local })
  }
}

// ── Écriture ───────────────────────────────────────────────────────────────

const deg = (rad) => r1((rad * 180) / Math.PI)
const pt = (piece, p) => pieces[piece].local(p).map(r1)
const headTop = Math.min(...body.map((p) => p[1]))
const skull = chord(trunk, R(0, headTop + 16), [1, 0])
const json = (v) => JSON.stringify(v)
const out = `// Fichier généré par scripts/generate-exercise-figure-front.mjs — ne pas modifier à la main.
// Source : silhouette de face de src/components/stats/human-body/HumanBodySvg.tsx.

export type FrontSegment =
  | 'chest'
  | 'pelvis'
  | 'head'
  | 'upper'
  | 'fore'
  | 'hand'
  | 'thigh'
  | 'shank'
  | 'foot'

/** Contour de chaque segment, dans le repère de son articulation (y = vers l'extrémité). */
export const FRONT_SHAPES: Record<FrontSegment, string> = {
${Object.entries(shapes)
  .map(([n, d]) => `  ${n}:\n    '${d}',`)
  .join('\n')}
}

export const FRONT_BOXES: Record<FrontSegment, [number, number, number, number]> = ${json(boxes)}

export const FRONT_JOINTS = {
  /** Repère bassin (origine : milieu des hanches). */
  lumbar: ${json(pt('pelvis', LUMBAR))} as [number, number],
  hip: ${json(pt('pelvis', hip))} as [number, number],
  crotch: ${json(pt('pelvis', CROTCH))} as [number, number],
  hipOut: ${json(pt('pelvis', HIP_OUT))} as [number, number],
  /** Repère buste (origine : lombaires). */
  neck: ${json(pt('chest', NECK))} as [number, number],
  shoulder: ${json(pt('chest', shoulder))} as [number, number],
  /** Repère tête (origine : base du cou, y négatif vers le haut). */
  headTop: ${r1((headTop - NECK[1]) * SCALE * HEAD_SCALE)},
  skullHalfWidth: ${r1(((skull[1] - skull[0]) / 2) * SCALE * HEAD_SCALE)},
  /** Centre de la paume, repère main. */
  grip: ${json(pt('hand', grip))} as [number, number],
  upperLength: ${r1(pieces.upper.length)},
  foreLength: ${r1(pieces.fore.length)},
  thighLength: ${r1(pieces.thigh.length)},
  shankLength: ${r1(pieces.shank.length)},
}

/** Angles de la silhouette d'origine (bras le long du corps, pieds légèrement écartés). */
export const FRONT_REST = {
  upper: ${deg(pieces.upper.rest)},
  fore: ${deg(pieces.fore.rest)},
  thigh: ${deg(pieces.thigh.rest)},
  shank: ${deg(pieces.shank.rest)},
}

/** Zones musculaires ; membres : côté droit (le gauche est rendu en miroir). */
export const FRONT_MUSCLE_SHAPES: Record<string, { seg: FrontSegment; d: string }[]> = {
${Object.entries(muscles)
  .map(
    ([n, list]) =>
      `  ${n}: [\n${list.map((m) => `    { seg: '${m.seg}', d: '${m.d}' },`).join('\n')}\n  ],`,
  )
  .join('\n')}
}
`
writeFileSync(TARGET, out)
console.log(
  `${TARGET} : ${out.length} octets`,
  Object.fromEntries(Object.entries(muscles).map(([n, l]) => [n, l.length])),
  { rest: Object.fromEntries(Object.entries(pieces).map(([n, p]) => [n, deg(p.rest)])) },
)
