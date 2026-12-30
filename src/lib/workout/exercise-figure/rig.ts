/**
 * Modèle articulé « RCoach exercice » : un personnage de profil (regard à
 * droite) rendu en SVG à partir d'une pose décrite par des angles.
 *
 * Un exercice = quelques lignes dans `poses.ts`. Les couleurs passent par les
 * variables CSS `--ex-*` (cf. `ExerciseStepIllustration.css`).
 *
 * Conventions d'angle (degrés) :
 * - membres : 0 = vers le bas, 90 = vers l'avant, 180 = vers le haut ;
 * - bassin / buste : 0 = droit, 90 = penché à l'horizontale vers l'avant,
 *   -90 = allongé sur le dos (tête à gauche).
 */

export const LINE = 'var(--ex-line, #2b2f36)'
export const BODY = 'var(--ex-body, #ece8de)'
export const MUSCLE = 'var(--ex-muscle, #ff8868)'
export const GEAR = 'var(--ex-gear, #89857c)'
export const GEAR_DARK = 'var(--ex-gear-dark, #626263)'
/** Épaisseur du contour. */
export const OUT = 8

export type FigureMuscle =
  | 'biceps'
  | 'triceps'
  | 'deltoids'
  | 'forearms'
  | 'pecs'
  | 'abs'
  | 'lats'
  | 'traps'
  | 'lowerBack'
  | 'glutes'
  | 'quads'
  | 'hamstrings'
  | 'calves'

export type FigureArmPose = {
  /** Angle du bras (ignoré si `reach`). */
  upper?: number
  /** Angle de l'avant-bras (ignoré si `reach`). */
  fore?: number
  /** Raccourci de perspective du bras (1 = pleine longueur). */
  upperK?: number
  foreK?: number
  /** Angle de la main ; par défaut dans l'axe de l'avant-bras. */
  hand?: number
  grip?: 'fist' | 'open'
  /**
   * Cible de la main, résolue par cinématique inverse. `chest` : repère du
   * buste ; `pelvis` : repère du bassin ; `floor` : [décalage x depuis l'épaule, hauteur au-dessus du sol] ;
   * `shoulder` : décalage depuis l'épaule. `bend` choisit le côté du coude.
   */
  reach?: {
    at: [number, number]
    frame: 'chest' | 'pelvis' | 'floor' | 'shoulder'
    bend?: 1 | -1
  }
}

export type FigureLegPose = {
  thigh: number
  shank: number
  /** Rotation du pied (0 = à plat, positif = pointe vers le bas). */
  foot?: number
}

export type FigurePose = {
  pelvis?: number
  /** Par défaut : même inclinaison que le bassin. */
  chest?: number
  /** Inclinaison de la tête relative au buste. */
  head?: number
  /** Haussement des épaules (unités de dessin). */
  shrug?: number
  /** Sol imposé, en unités sous la hanche (pieds en l'air, machine assise…). */
  floor?: number
  /** Sol imposé, en unités sous le pied proche (pieds sur une caisse). */
  lift?: number
  arm: FigureArmPose
  farArm?: Partial<FigureArmPose>
  leg: FigureLegPose
  farLeg?: Partial<FigureLegPose>
}

export type FigureGear = {
  dumbbell?: boolean
  /** Angle écran de l'haltère ; par défaut perpendiculaire à la main. */
  dumbbellAngle?: number
  barbell?: boolean
  kettlebell?: boolean
  /** Disque ou médecine-ball tenu en main. */
  plate?: boolean
  /** Roue abdominale. */
  wheel?: boolean
  /** Barre fixe (traction), vue en bout. */
  bar?: boolean
  dipBars?: boolean
  /** Poulie : [décalage x depuis le point d'ancrage, hauteur au-dessus du sol]. */
  cable?: [number, number]
  /** flat : planche le long du dos ; incline : dossier + assise ; seat : assise ; prone : appui ventral. */
  bench?: 'flat' | 'incline' | 'seat' | 'prone'
  /** Plateau de presse sous les pieds. */
  footplate?: boolean
  /** Mur derrière le dos. */
  wall?: boolean
  /** Vélo d'appartement : selle sous le bassin, guidon sous la main. */
  bike?: boolean
  props?: FigureProp[]
}

/** Caisse / banc posé au sol sous un appui du corps. */
export type FigureProp = {
  under: 'feet' | 'farFoot' | 'hands' | 'hips' | 'shoulders'
  w?: number
  /** Hauteur ; par défaut jusqu'au sol. */
  h?: number
  dx?: number
  /** Dépassement au-dessus du point d'appui (mur sous la main). */
  rise?: number
}

export type FigureExercise = {
  /** Identifiant unique : préfixe des `id` SVG. */
  id: string
  muscles: FigureMuscle[]
  gear?: FigureGear
  /** Point fixe entre les étapes (défaut : pieds). */
  anchor?: FigureAnchor
  steps: { label: string; pose: FigurePose }[]
}

export type FigureAnchor = 'feet' | 'hands' | 'hips' | 'knees'

export type Point = [number, number]
/** `flip` : repère en miroir (côté gauche de la figure de face). */
export type Frame = { x: number; y: number; rot: number; flip?: boolean }
export type Box = [number, number, number, number]
/** Cubique [x0,y0,…,x3,y3], épaisseur, profil d'effilage. */
export type Stroke = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number?,
  ('both' | 'start' | 'end')?,
]

const RAD = Math.PI / 180
export const r1 = (n: number) => Math.round(n * 10) / 10
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const dir = (a: number): Point => [Math.sin(a * RAD), Math.cos(a * RAD)]
export const at = (f: Frame, [px, y]: Point): Point => {
  const x = f.flip ? -px : px
  const c = Math.cos(f.rot * RAD)
  const s = Math.sin(f.rot * RAD)
  return [f.x + x * c - y * s, f.y + x * s + y * c]
}
export const tf = (f: Frame) =>
  `translate(${r1(f.x)},${r1(f.y)}) rotate(${r1(f.rot)})${f.flip ? ' scale(-1,1)' : ''}`

// ── Tracés ─────────────────────────────────────────────────────────────────

/** Trait intérieur effilé (forme pleine) le long d'une cubique. */
function taper(stroke: Stroke, k: number): string {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = stroke
    .slice(0, 8)
    .map((v, i) => (i % 2 ? (v as number) * k : (v as number)))
  const w = stroke[8] ?? 5
  const mode = stroke[9] ?? 'both'
  const N = 14
  const left: Point[] = []
  const right: Point[] = []
  for (let i = 0; i <= N; i++) {
    const t = i / N
    const u = 1 - t
    const x = u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3
    const y = u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3
    const dx = 3 * u * u * (x1 - x0) + 6 * u * t * (x2 - x1) + 3 * t * t * (x3 - x2)
    const dy = 3 * u * u * (y1 - y0) + 6 * u * t * (y2 - y1) + 3 * t * t * (y3 - y2)
    const d = Math.hypot(dx, dy) || 1
    let f: number
    if (mode === 'both') f = Math.sin(Math.PI * t) ** 0.6
    else if (mode === 'start') f = Math.sin((Math.PI / 2) * (1 - t)) ** 0.7
    else f = Math.sin((Math.PI / 2) * t) ** 0.7
    const h = (w / 2) * Math.max(f, 0.12)
    left.push([x - (dy / d) * h, y + (dx / d) * h])
    right.push([x + (dy / d) * h, y - (dx / d) * h])
  }
  return `M${[...left, ...right.reverse()].map(([x, y]) => `${r1(x)} ${r1(y)}`).join('L')}Z`
}

export const strokes = (list: Stroke[], k = 1) =>
  list.length ? `<path style="fill:${LINE}" d="${list.map((s) => taper(s, k)).join('')}"/>` : ''

const ARITY: Record<string, number> = { M: 2, L: 2, C: 6, A: 7, Z: 0 }

/** Raccourci (perspective) : écrase un tracé le long de l'axe du segment. */
export function scalePathY(d: string, k: number): string {
  if (k === 1) return d
  const tokens = d.match(/[MLCAZ]|-?\d+\.?\d*/g) ?? []
  const out: (string | number)[] = []
  let i = 0
  while (i < tokens.length) {
    const cmd = tokens[i++]
    out.push(cmd)
    const n = ARITY[cmd] ?? 0
    const v = tokens.slice(i, i + n).map(Number)
    i += n
    if (cmd === 'A') out.push(v[0], r1(v[1] * k), v[2], v[3], v[4], v[5], r1(v[6] * k))
    else v.forEach((x, j) => out.push(j % 2 ? r1(x * k) : x))
  }
  return out.join(' ')
}

// ── Anatomie (repères locaux, x = avant) ───────────────────────────────────

export const UPPER_LEN = 150
export const FORE_LEN = 126
export const GRIP = 22
export const THIGH_LEN = 200
export const SHANK_LEN = 185
const LUMBAR: Point = [0, -75] // dans le repère bassin
const NECK: Point = [6, -196] // dans le repère buste
const SHOULDER: Point = [-2, -166]
/** Décalage des membres du côté opposé (fausse perspective). */
const FAR: Point = [22, -4]

/** `b` : saillie du biceps (0 = relâché, 1 = contracté). */
const upperArmD = (b: number) => {
  const bx = 40 + 9 * b
  return `M -34 -4 C -41 -40 -8 -52 12 -48 C 33 -44 43 -20 41 6 C 40 22 37 32 34 42 C ${bx + 4} ${66 - 8 * b} ${bx + 2} ${108 - 10 * b} 28 ${138 - 6 * b} C 26 148 24 158 23 150 A 23 23 0 0 1 -23 150 C -24 138 -31 128 -35 112 C -45 86 -45 50 -38 24 C -36 14 -34 4 -34 -4 Z`
}
export const FOREARM_D =
  'M -23 0 A 23 23 0 0 1 23 0 C 37 22 35 58 25 88 C 21 102 18 114 17 126 L -14 126 C -16 110 -22 96 -26 70 C -30 44 -28 20 -23 0 Z'
export const FIST_D =
  'M -15 -4 C -21 8 -23 25 -18 37 C -13 48 6 50 17 43 C 27 36 27 20 23 10 C 21 4 19 0 17 -4 Z'
export const OPEN_D = 'M -15 -4 C -18 12 -17 34 -12 54 C -9 64 3 66 8 57 C 15 40 19 16 17 -4 Z'
export const THIGH_D =
  'M -46 0 A 46 46 0 0 1 46 0 C 53 50 50 130 31 186 C 30 192 29 196 29 200 A 29 29 0 0 1 -29 200 C -30 180 -40 120 -46 60 C -48 40 -48 20 -46 0 Z'
const SHANK_D =
  'M -29 0 A 29 29 0 0 1 29 0 C 30 20 28 40 24 60 C 20 110 17 150 16 185 A 16 16 0 0 1 -16 185 C -16 170 -14 160 -16 145 C -38 110 -43 60 -29 0 Z'
const FOOT_D =
  'M -17 0 C -24 14 -27 26 -24 36 C -23 41 -19 42 -14 42 L 80 42 C 91 42 93 32 85 26 C 66 15 38 8 17 0 Z'
const PELVIS_D =
  'M 46 0 A 46 46 0 0 1 -34 31 C -58 24 -71 -16 -58 -48 C -52 -62 -46 -68 -44 -75 A 44 44 0 0 1 44 -75 C 46 -50 46 -20 46 0 Z'
const CHEST_D =
  'M -44 0 C -50 -40 -67 -90 -64 -140 C -62 -175 -50 -195 -30 -208 L 30 -196 C 56 -180 68 -150 66 -120 C 64 -104 56 -96 48 -92 C 53 -60 50 -30 44 0 A 44 44 0 0 1 -44 0 Z'
const HEAD_D =
  'M -27 0 C -27 -20 -25 -40 -23 -58 C -35 -74 -47 -100 -45 -125 C -43 -165 -2 -189 36 -177 C 58 -169 67 -150 65 -132 L 69 -124 L 65 -117 L 81 -97 L 67 -91 L 71 -83 L 65 -79 L 69 -72 C 73 -59 59 -49 45 -53 C 35 -55 28 -58 23 -58 C 23 -38 25 -18 27 0 A 27 27 0 0 1 -27 0 Z'
const HAIR_D =
  'M -60 -84 L -64 -200 L 40 -205 L 75 -160 C 52 -160 32 -150 26 -132 C 23 -120 19 -114 10 -113 C 3 -104 3 -92 -2 -84 C -12 -76 -24 -76 -36 -81 Z'
const EAR_D = 'M -5 -110 C -2 -122 17 -122 18 -108 C 19 -97 11 -86 3 -86 C -4 -86 -7 -98 -5 -110 Z'

const BBOX = {
  upper: [-46, -52, 50, 173],
  fore: [-30, -23, 37, 126],
  hand: [-23, -4, 27, 66],
  thigh: [-48, -46, 53, 229],
  shank: [-43, -29, 30, 201],
  foot: [-27, 0, 93, 42],
  pelvis: [-71, -119, 46, 46],
  chest: [-67, -210, 68, 44],
  head: [-47, -190, 81, 27],
} satisfies Record<string, Box>

export const LINES = {
  upper: [
    [-33, 22, -18, 46, 10, 50, 34, 42, 5],
    [-36, 60, -26, 80, -22, 104, -24, 128, 4.5],
    [-4, -30, -14, -10, -14, 14, -8, 34, 4],
  ],
  fore: [
    [6, 10, 14, 34, 12, 66, 5, 96, 4.5],
    [-16, 30, -12, 56, -10, 84, -8, 108, 3.5],
  ],
  fist: [
    [-9, 26, -9, 34, -8, 42, -6, 47, 3.5, 'end'],
    [1, 27, 1, 35, 2, 43, 3, 48, 3.5, 'end'],
    [11, 26, 11, 34, 12, 40, 13, 45, 3.5, 'end'],
    [-17, 14, -6, 6, 10, 6, 22, 14, 3.5],
  ],
  open: [
    [-4, 30, -3, 40, -2, 50, -2, 58, 3, 'end'],
    [5, 28, 5, 38, 5, 46, 4, 54, 3, 'end'],
  ],
  thigh: [
    [41, 15, 49, 75, 44, 135, 34, 179, 4.5],
    [-26, 45, -33, 95, -27, 145, -18, 181, 4],
    [6, 186, 14, 196, 24, 199, 32, 196, 4],
    // Ourlet du short.
    [-48, 96, -20, 104, 20, 104, 54, 94, 5.5],
  ],
  shank: [[-18, 35, -6, 75, -8, 125, -13, 163, 4.5]],
  foot: [
    [1, 4, 7, -3, 13, -1, 15, 5, 3.5],
    [56, 30, 62, 27, 68, 29, 72, 33, 3.5],
  ],
  chest: [
    [47, -104, 38, -101, 28, -105, 20, -113, 6, 'start'],
    [49, -73, 42, -71, 36, -73, 30, -77, 4.5, 'start'],
    [50, -45, 43, -43, 37, -45, 31, -48, 4.5, 'start'],
    [49, -19, 42, -17, 36, -18, 31, -21, 4.5, 'start'],
    [32, -93, 28, -65, 28, -35, 31, -1, 4],
    [-42, -150, -30, -130, -28, -100, -36, -70, 4],
    [-46, -56, -40, -40, -38, -20, -40, 0, 3.5],
    [-22, -200, -6, -191, 10, -189, 28, -194, 4],
  ],
  head: [
    [0, -106, 6, -112, 12, -108, 10, -100, 3.5],
    [10, -82, 18, -64, 32, -55, 46, -53, 5, 'start'],
    [46, -120, 51, -122, 56, -122, 61, -121, 4],
    // Sterno-cléido-mastoïdien : de l'oreille à la clavicule.
    [2, -80, 8, -56, 16, -30, 26, -10, 4.5],
  ],
} satisfies Record<string, Stroke[]>

/** Points du contour susceptibles de toucher le sol (pose allongée, à genoux…). */
const TORSO_CONTACTS: Record<'pelvis' | 'chest' | 'head', Point[]> = {
  pelvis: [
    [-70, -16],
    [-34, 31],
    [0, 46],
    [46, -10],
  ],
  chest: [
    [-66, -140],
    [-50, -40],
    [67, -120],
    [50, -40],
  ],
  head: [
    [-46, -125],
    [81, -97],
  ],
}
const LEG_CONTACTS: Record<'thigh' | 'shank', Point[]> = {
  thigh: [
    [-47, 60],
    [52, 60],
    [-29, 205],
    [29, 205],
  ],
  shank: [
    [-42, 60],
    [29, 30],
  ],
}

/** Plis de flexion : bord du segment distal, découpé par le segment proximal. */
const ELBOW_CREASE: Stroke = [23, 0, 37, 22, 35, 58, 25, 88, 9, 'end']
const ELBOW_BACK_CREASE: Stroke = [-23, 0, -28, 20, -30, 44, -26, 70, 9, 'end']
const KNEE_CREASE: Stroke = [-29, 0, -43, 60, -38, 110, -16, 145, 9, 'end']

type Segment = 'upper' | 'fore' | 'chest' | 'pelvis' | 'thigh' | 'shank'

/** Zones musculaires : elles débordent du contour et sont découpées par le segment. */
const MUSCLES: Record<FigureMuscle, { seg: Segment; d: (b: number) => string }> = {
  biceps: {
    seg: 'upper',
    d: (b) =>
      `M 14 ${52 - 2 * b} C 30 36 70 40 70 90 C 70 ${130 - 10 * b} 34 ${152 - 12 * b} 24 ${146 - 12 * b} C 14 ${138 - 12 * b} 8 112 8 88 C 8 70 9 60 14 ${52 - 2 * b} Z`,
  },
  triceps: {
    seg: 'upper',
    d: () =>
      'M -10 44 C -30 34 -70 50 -70 90 C -70 124 -36 144 -24 140 C -14 124 -9 104 -8 84 C -8 68 -8 54 -10 44 Z',
  },
  deltoids: {
    seg: 'upper',
    d: () => 'M -70 -70 L 70 -70 L 70 34 C 46 44 22 50 4 54 C -12 50 -32 40 -70 22 Z',
  },
  forearms: {
    seg: 'fore',
    d: () => 'M -50 8 C -20 0 20 0 50 8 L 34 86 C 14 94 -10 94 -30 86 Z',
  },
  pecs: {
    seg: 'chest',
    d: () =>
      'M 22 -188 L 100 -188 L 100 -94 C 74 -90 56 -92 46 -93 C 32 -97 20 -110 16 -130 C 13 -156 16 -176 22 -188 Z',
  },
  abs: {
    seg: 'chest',
    d: () => 'M 24 -84 L 90 -84 L 90 30 L 26 30 C 18 0 18 -50 24 -84 Z',
  },
  lats: {
    seg: 'chest',
    d: () => 'M -100 -150 L -30 -150 C -8 -122 -6 -70 -26 -28 L -100 -18 Z',
  },
  traps: {
    seg: 'chest',
    d: () => 'M -100 -230 L -8 -230 C -14 -196 -20 -172 -28 -152 L -100 -152 Z',
  },
  lowerBack: {
    seg: 'chest',
    d: () => 'M -100 -44 L -26 -44 C -20 -24 -20 10 -24 40 L -100 40 Z',
  },
  glutes: {
    seg: 'pelvis',
    d: () => 'M -100 -52 C -44 -58 -10 -32 -8 -2 C -8 22 -22 40 -44 50 L -100 62 Z',
  },
  quads: {
    seg: 'thigh',
    d: () => 'M 8 46 C 30 32 80 40 80 60 L 70 184 C 46 190 22 186 14 170 C 4 130 2 82 8 46 Z',
  },
  hamstrings: {
    seg: 'thigh',
    d: () =>
      'M -10 52 C -30 42 -80 46 -80 62 L -70 178 C -44 188 -22 184 -14 170 C -6 130 -6 92 -10 52 Z',
  },
  calves: {
    seg: 'shank',
    d: () => 'M -2 8 L -70 8 L -60 150 L -10 150 C -1 100 0 52 -2 8 Z',
  },
}

// ── Mise en place ──────────────────────────────────────────────────────────

type ArmLayout = {
  U: Frame
  F: Frame
  H: Frame
  grip: Point
  upper: number
  fore: number
  kU: number
  kF: number
  open: boolean
}
type LegLayout = {
  T: Frame
  S: Frame
  F: Frame
  knee: Point
  ankle: Point
  low: number
  footLow: number
  flex: number
}
type Layout = {
  P: Frame
  C: Frame
  H: Frame
  arm: ArmLayout
  farArm: ArmLayout
  leg: LegLayout
  farLeg: LegLayout
  ground: number
  /** Point fixe de l'exercice, ramené à l'origine du cadre. */
  origin: Point
  ext: Point[]
  /** Décor derrière le personnage : banc, caisses, mur, câbles. */
  back: string
}

/** Cinématique inverse à deux segments : angles du bras pour atteindre `target`. */
function solveArm(shoulder: Point, target: Point, bend: number, foreLen: number) {
  const dx = target[0] - shoulder[0]
  const dy = target[1] - shoulder[1]
  const raw = Math.hypot(dx, dy) || 1
  const d = clamp(raw, Math.abs(UPPER_LEN - foreLen) + 1, UPPER_LEN + foreLen - 0.5)
  const base = Math.atan2(dx, dy) / RAD
  const cos = (UPPER_LEN * UPPER_LEN + d * d - foreLen * foreLen) / (2 * UPPER_LEN * d)
  const upper = base + bend * (Math.acos(clamp(cos, -1, 1)) / RAD)
  const [ux, uy] = dir(upper)
  const elbow: Point = [shoulder[0] + UPPER_LEN * ux, shoulder[1] + UPPER_LEN * uy]
  const reach: Point = [shoulder[0] + (dx * d) / raw, shoulder[1] + (dy * d) / raw]
  const fore = Math.atan2(reach[0] - elbow[0], reach[1] - elbow[1]) / RAD
  return { upper, fore }
}

function layout(pose: FigurePose, gear: FigureGear, anchor: FigureAnchor): Layout {
  const ext: Point[] = []
  const grow = (f: Frame, [x0, y0, x1, y1]: Box, k = 1) => {
    ext.push(at(f, [x0, y0 * k]), at(f, [x1, y0 * k]), at(f, [x0, y1 * k]), at(f, [x1, y1 * k]))
  }

  const P: Frame = { x: 0, y: 0, rot: pose.pelvis ?? 0 }
  const lumbar = at(P, LUMBAR)
  const C: Frame = {
    x: lumbar[0],
    y: lumbar[1],
    rot: pose.chest ?? pose.pelvis ?? 0,
  }
  const neck = at(C, NECK)
  const H: Frame = { x: neck[0], y: neck[1], rot: C.rot + (pose.head ?? 0) }
  grow(P, BBOX.pelvis)
  grow(C, BBOX.chest)
  grow(H, BBOX.head)

  const legOf = (spec: FigureLegPose, hip: Point): LegLayout => {
    const T: Frame = { x: hip[0], y: hip[1], rot: -spec.thigh }
    const [tx, ty] = dir(spec.thigh)
    const knee: Point = [hip[0] + THIGH_LEN * tx, hip[1] + THIGH_LEN * ty]
    const S: Frame = { x: knee[0], y: knee[1], rot: -spec.shank }
    const [sx, sy] = dir(spec.shank)
    const ankle: Point = [knee[0] + SHANK_LEN * sx, knee[1] + SHANK_LEN * sy]
    const F: Frame = { x: ankle[0], y: ankle[1], rot: spec.foot ?? 0 }
    grow(T, BBOX.thigh)
    grow(S, BBOX.shank)
    grow(F, BBOX.foot)
    const soles: Point[] = [
      [-24, 42],
      [85, 42],
      [90, 30],
      [-26, 26],
    ]
    const footLow = Math.max(...soles.map((q) => at(F, q)[1]))
    // Points bas possibles hors pied (genou au sol, jambe allongée…).
    const low = Math.max(
      footLow,
      ...LEG_CONTACTS.thigh.map((q) => at(T, q)[1]),
      ...LEG_CONTACTS.shank.map((q) => at(S, q)[1]),
    )
    return {
      T,
      S,
      F,
      knee,
      ankle,
      low,
      footLow,
      flex: spec.thigh - spec.shank,
    }
  }
  const leg = legOf(pose.leg, [0, 0])
  const farLeg = legOf({ ...pose.leg, ...pose.farLeg }, FAR)
  const ground =
    pose.floor ??
    (pose.lift !== undefined ? leg.footLow + pose.lift : undefined) ??
    Math.max(
      leg.low,
      farLeg.low,
      ...TORSO_CONTACTS.pelvis.map((q) => at(P, q)[1]),
      ...TORSO_CONTACTS.chest.map((q) => at(C, q)[1]),
      ...TORSO_CONTACTS.head.map((q) => at(H, q)[1]),
    )

  const shoulder = at(C, [SHOULDER[0], SHOULDER[1] - (pose.shrug ?? 0)])
  const armOf = (spec: FigureArmPose, origin: Point): ArmLayout => {
    let upper = spec.upper ?? 0
    let fore = spec.fore ?? 0
    if (spec.reach) {
      const [rx, ry] = spec.reach.at
      let target: Point
      if (spec.reach.frame === 'floor') target = [origin[0] + rx, ground - ry]
      else if (spec.reach.frame === 'chest' || spec.reach.frame === 'pelvis') {
        const frame = spec.reach.frame === 'chest' ? C : P
        target = at(
          {
            ...frame,
            x: frame.x + origin[0] - shoulder[0],
            y: frame.y + origin[1] - shoulder[1],
          },
          [rx, ry],
        )
      } else target = [origin[0] + rx, origin[1] + ry]
      // Main réorientée : la cible est le poignet ; sinon le centre de la prise.
      const foreLen = spec.hand === undefined ? FORE_LEN + GRIP : FORE_LEN
      ;({ upper, fore } = solveArm(origin, target, spec.reach.bend ?? -1, foreLen))
    }
    const kU = spec.upperK ?? 1
    const kF = spec.foreK ?? 1
    const U: Frame = { x: origin[0], y: origin[1], rot: -upper }
    const [ux, uy] = dir(upper)
    const elbow: Point = [origin[0] + UPPER_LEN * kU * ux, origin[1] + UPPER_LEN * kU * uy]
    const F: Frame = { x: elbow[0], y: elbow[1], rot: -fore }
    const [fx, fy] = dir(fore)
    const wrist: Point = [elbow[0] + FORE_LEN * kF * fx, elbow[1] + FORE_LEN * kF * fy]
    const handAngle = spec.hand ?? fore
    const Hn: Frame = { x: wrist[0], y: wrist[1], rot: -handAngle }
    const [hx, hy] = dir(handAngle)
    const grip: Point = [wrist[0] + GRIP * hx, wrist[1] + GRIP * hy]
    grow(U, BBOX.upper, kU)
    grow(F, BBOX.fore, kF)
    grow(Hn, BBOX.hand)
    return {
      U,
      F,
      H: Hn,
      grip,
      upper,
      fore,
      kU,
      kF,
      open: spec.grip === 'open',
    }
  }
  const arm = armOf(pose.arm, shoulder)
  const farArm = armOf({ ...pose.arm, ...pose.farArm }, [
    shoulder[0] + FAR[0] * 0.75,
    shoulder[1] + FAR[1],
  ])

  const around = (c: Point, r: number) => ext.push([c[0] - r, c[1] - r], [c[0] + r, c[1] + r])
  if (gear.dumbbell) {
    around(arm.grip, 66)
    around(farArm.grip, 66)
  }
  if (gear.kettlebell) {
    around([arm.grip[0], arm.grip[1] + 40], 40)
    around([farArm.grip[0], farArm.grip[1] + 40], 40)
  }
  if (gear.barbell) around(arm.grip, 68)
  if (gear.plate || gear.wheel) around(arm.grip, 42)
  if (gear.bar) around(arm.grip, 30)
  if (gear.dipBars) around(arm.grip, 70)

  const origin: Point =
    anchor === 'hands'
      ? arm.grip
      : anchor === 'hips'
        ? [0, ground]
        : anchor === 'knees'
          ? [leg.knee[0], ground]
          : [leg.ankle[0], ground]

  let back = benchSvg(gear, C, ground, ext)
  const box = (x: number, top: number, w: number, h: number) => {
    ext.push([x, top], [x + w, top + h])
    return `<rect x="${r1(x)}" y="${r1(top)}" width="${r1(w)}" height="${r1(h)}" rx="6" style="fill:${GEAR};stroke:${LINE}" stroke-width="${OUT}"/><rect x="${r1(x + 8)}" y="${r1(top + 7)}" width="${r1(w - 16)}" height="7" rx="3" style="fill:${GEAR_DARK}"/>`
  }
  for (const prop of gear.props ?? []) {
    const w = prop.w ?? 170
    let c: Point
    if (prop.under === 'feet') c = [leg.ankle[0] + 30, leg.footLow]
    else if (prop.under === 'farFoot') c = [farLeg.ankle[0] + 30, farLeg.footLow]
    else if (prop.under === 'hands') c = [arm.grip[0], arm.grip[1] + 26]
    else if (prop.under === 'hips')
      c = [at(P, [-14, 0])[0], Math.max(...TORSO_CONTACTS.pelvis.map((q) => at(P, q)[1]))]
    else c = at(C, [-68, -130])
    const top = c[1] + OUT / 2 - (prop.rise ?? 0)
    const h = prop.h ?? ground - top
    if (h > 12) back += box(c[0] + (prop.dx ?? 0) - w / 2, top, w, h)
  }
  if (gear.wall) {
    const x = Math.min(at(C, [-68, -140])[0], at(P, [-70, -16])[0]) - 30
    back += box(x, ground - 760, 26, 760)
  }
  if (gear.bike) back += bikeSvg(arm.grip, ground, ext)
  if (gear.footplate) {
    const a = at(leg.F, [-40, 48])
    const b = at(leg.F, [110, 48])
    ext.push(a, b)
    back += `<g transform="${tf(leg.F)}"><rect x="-40" y="46" width="150" height="18" rx="5" style="fill:${GEAR_DARK};stroke:${LINE}" stroke-width="${OUT}"/></g>`
  }
  if (gear.cable) {
    const pulley: Point = [origin[0] + gear.cable[0], ground - gear.cable[1]]
    ext.push([pulley[0] - 24, pulley[1] - 24], [pulley[0] + 24, pulley[1] + 24])
    const line = (g: Point) =>
      `<path d="M ${r1(pulley[0])} ${r1(pulley[1])} L ${r1(g[0])} ${r1(g[1])}" fill="none" style="stroke:${LINE}" stroke-width="4.5"/>`
    back +=
      line(farArm.grip) +
      line(arm.grip) +
      `<circle cx="${r1(pulley[0])}" cy="${r1(pulley[1])}" r="16" style="fill:${GEAR};stroke:${LINE}" stroke-width="6"/><circle cx="${r1(pulley[0])}" cy="${r1(pulley[1])}" r="4" style="fill:${LINE}"/>`
  }

  return { P, C, H, arm, farArm, leg, farLeg, ground, origin, ext, back }
}

function bikeSvg(grip: Point, ground: number, ext: Point[]): string {
  const [gx, gy] = grip
  const wheel: Point = [gx + 10, ground - 104]
  ext.push([-110, ground], [wheel[0] + 100, ground], [gx + 30, gy])
  const tube = (d: string) =>
    `<path d="${d}" fill="none" style="stroke:${LINE}" stroke-width="30"/><path d="${d}" fill="none" style="stroke:${GEAR}" stroke-width="16"/>`
  return (
    tube(`M -10 64 L 40 ${r1(ground - 90)} L ${r1(wheel[0])} ${r1(wheel[1])} L ${r1(gx)} ${r1(gy)}`) +
    tube(`M -90 ${r1(ground - 14)} L ${r1(wheel[0] + 80)} ${r1(ground - 14)}`) +
    tube(`M 40 ${r1(ground - 90)} L 40 ${r1(ground - 14)}`) +
    `<circle cx="${r1(wheel[0])}" cy="${r1(wheel[1])}" r="76" style="fill:${GEAR_DARK};stroke:${LINE}" stroke-width="${OUT}"/><circle cx="${r1(wheel[0])}" cy="${r1(wheel[1])}" r="18" style="fill:${GEAR};stroke:${LINE}" stroke-width="5"/>` +
    `<rect x="-86" y="48" width="130" height="26" rx="12" style="fill:${GEAR_DARK};stroke:${LINE}" stroke-width="${OUT}"/>`
  )
}

function benchSvg(gear: FigureGear, C: Frame, ground: number, ext: Point[]): string {
  if (!gear.bench) return ''
  const tube = (x: number, y: number, w: number, h: number) =>
    `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" rx="3" style="fill:${BODY};stroke:${LINE}" stroke-width="${OUT}"/>`
  const post = (x: number, top: number) => {
    ext.push([x - 40, ground], [x + 40, ground])
    return tube(x - 8, top, 16, ground - top - 8) + tube(x - 36, ground - 14, 72, 14)
  }
  const pad = (x: number, y: number, w: number, h: number, frame?: Frame) => {
    const edge = frame
      ? `<rect x="${r1(x + w - 12)}" y="${r1(y + 6)}" width="7" height="${r1(h - 12)}" rx="3" style="fill:${LINE}"/>`
      : `<rect x="${r1(x + 6)}" y="${r1(y + 4)}" width="${r1(w - 12)}" height="7" rx="3" style="fill:${LINE}"/>`
    return `<g${frame ? ` transform="${tf(frame)}"` : ''}><rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" rx="9" style="fill:${GEAR_DARK};stroke:${LINE}" stroke-width="${OUT}"/>${edge}</g>`
  }
  if (gear.bench === 'flat') {
    // Planche le long du dos, quelle que soit l'inclinaison (plat, décliné).
    const head = at(C, [-99, -300])
    const hips = at(C, [-99, 90])
    ext.push(at(C, [-99, -390]), at(C, [-99, 150]))
    return post(head[0], head[1]) + post(hips[0], hips[1]) + pad(-99, -390, 30, 540, C)
  }
  if (gear.bench === 'prone') {
    const top = at(C, [84, -150])
    const low = at(C, [84, 20])
    ext.push(at(C, [100, -200]), at(C, [100, 60]))
    return post(top[0], top[1]) + post(low[0], low[1]) + pad(69, -200, 30, 260, C)
  }
  const seatY = 50
  if (gear.bench === 'seat') {
    ext.push([-120, seatY])
    return post(-70, seatY + 22) + post(70, seatY + 22) + pad(-120, seatY, 250, 28)
  }
  const seatEnd = 190
  const seatStart = Math.min(at(C, [-98, 30])[0], -70)
  const top = at(C, [-98, -250])
  ext.push(at(C, [-99, -390]))
  return (
    post(top[0] + 10, top[1]) +
    post(seatEnd - 50, seatY + 22) +
    tube(top[0] + 10, seatY + 26, seatEnd - 60 - top[0], 14) +
    pad(seatStart, seatY, seatEnd - seatStart, 28) +
    pad(-99, -390, 30, 425, C)
  )
}

// ── Rendu ──────────────────────────────────────────────────────────────────

export type LimbSegment = {
  d: string
  f: Frame
  k?: number
  lines?: Stroke[]
  muscles?: string[]
}

/**
 * Membre à charnière : contour commun aux segments (pas de couture au coude /
 * genou), muscles et traits découpés par leur segment, pli quand ça fléchit.
 */
export function limb(prefix: string, segs: LimbSegment[], crease: Stroke | null) {
  const ids = segs.map((_, i) => `${prefix}${i}`)
  const defs =
    segs.map((s, i) => `<path id="${ids[i]}" d="${s.d}"/>`).join('') +
    `<g id="${prefix}">${segs.map((s, i) => `<use href="#${ids[i]}" transform="${tf(s.f)}"/>`).join('')}</g>` +
    segs
      .slice(0, 2)
      .map(
        (s, i) =>
          `<clipPath id="${ids[i]}c"><use href="#${ids[i]}" transform="${tf(s.f)}"/></clipPath>`,
      )
      .join('')
  const inner = (s: LimbSegment) =>
    `<g transform="${tf(s.f)}">${(s.muscles ?? []).map(musclePath).join('')}${strokes(s.lines ?? [], s.k)}</g>`
  const repaint = segs
    .slice(1)
    .map((s, i) => `<use href="#${ids[i + 1]}" transform="${tf(s.f)}" style="fill:${BODY}"/>`)
    .join('')
  const svg =
    unionSvg(prefix) +
    `<g clip-path="url(#${ids[0]}c)">${inner(segs[0])}${repaint}${
      crease ? `<g transform="${tf(segs[1].f)}">${strokes([crease], segs[1].k)}</g>` : ''
    }</g>` +
    `<g clip-path="url(#${ids[1]}c)">${inner(segs[1])}</g>` +
    (segs[2] ? `<g transform="${tf(segs[2].f)}">${strokes(segs[2].lines ?? [])}</g>` : '')
  return { defs, svg }
}

export const musclePath = (d: string) =>
  `<path d="${d}" style="fill:${MUSCLE};stroke:${LINE}" stroke-width="6"/>`

/** Contour extérieur d'un groupe de formes : trait épais puis aplat par-dessus. */
export const unionSvg = (id: string) =>
  `<use href="#${id}" style="fill:${LINE};stroke:${LINE}" stroke-width="${OUT * 2}"/><use href="#${id}" style="fill:${BODY}"/>`

export function dumbbellSvg(): string {
  const plate = (x: number, y: number, w: number, h: number, left: boolean) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" style="fill:${GEAR};stroke:${LINE}" stroke-width="6.5"/>` +
    `<rect x="${left ? x + 3 : x + w - 9}" y="${y + 4}" width="6" height="${h - 8}" rx="2" style="fill:${GEAR_DARK}"/>`
  return (
    `<rect x="-46" y="-7" width="92" height="14" style="fill:${GEAR_DARK};stroke:${LINE}" stroke-width="6.5"/>` +
    plate(-61, -30, 16, 60, true) +
    plate(-46, -41, 19, 82, true) +
    plate(45, -30, 16, 60, false) +
    plate(27, -41, 19, 82, false)
  )
}

function draw(L: Layout, p: string, muscles: FigureMuscle[], gear: FigureGear) {
  const of = (seg: Segment) => muscles.map((m) => MUSCLES[m]).filter((m) => m.seg === seg)
  const defs: string[] = []
  const out: string[] = [L.back]

  const armLayer = (a: ArmLayout, key: string) => {
    const rel = a.fore - a.upper
    const b = clamp((rel - 30) / 100, 0, 1)
    const crease = rel > 70 ? ELBOW_CREASE : rel < -70 ? ELBOW_BACK_CREASE : null
    const r = limb(
      `${p}-${key}`,
      [
        {
          d: scalePathY(upperArmD(b), a.kU),
          f: a.U,
          k: a.kU,
          lines: LINES.upper,
          muscles: of('upper').map((m) => scalePathY(m.d(b), a.kU)),
        },
        {
          d: scalePathY(FOREARM_D, a.kF),
          f: a.F,
          k: a.kF,
          lines: LINES.fore,
          muscles: of('fore').map((m) => scalePathY(m.d(b), a.kF)),
        },
        {
          d: a.open ? OPEN_D : FIST_D,
          f: a.H,
          lines: a.open ? LINES.open : LINES.fist,
        },
      ],
      crease,
    )
    defs.push(r.defs)
    const held = gear.dumbbell
      ? `<g transform="translate(${r1(a.grip[0])},${r1(a.grip[1])}) rotate(${r1(gear.dumbbellAngle ?? a.H.rot)})">${dumbbellSvg()}</g>`
      : gear.kettlebell
        ? `<g transform="translate(${r1(a.grip[0])},${r1(a.grip[1])})"><path d="M -17 4 C -26 30 26 30 17 4" fill="none" style="stroke:${LINE}" stroke-width="15"/><path d="M -17 4 C -26 30 26 30 17 4" fill="none" style="stroke:${GEAR}" stroke-width="6"/><circle cy="46" r="33" style="fill:${GEAR_DARK};stroke:${LINE}" stroke-width="${OUT}"/><path d="M -14 34 C -6 26 8 26 16 34" fill="none" style="stroke:${GEAR}" stroke-width="5"/></g>`
        : ''
    return held + r.svg
  }
  const legLayer = (l: LegLayout, key: string) => {
    const r = limb(
      `${p}-${key}`,
      [
        {
          d: THIGH_D,
          f: l.T,
          lines: LINES.thigh,
          muscles: of('thigh').map((m) => m.d(0)),
        },
        {
          d: SHANK_D,
          f: l.S,
          lines: LINES.shank,
          muscles: of('shank').map((m) => m.d(0)),
        },
        { d: FOOT_D, f: l.F, lines: LINES.foot },
      ],
      l.flex > 70 ? KNEE_CREASE : null,
    )
    defs.push(r.defs)
    return r.svg
  }
  const zone = (seg: Segment) =>
    of(seg)
      .map((m) => musclePath(m.d(0)))
      .join('')

  defs.push(
    `<path id="${p}-pv" d="${PELVIS_D}"/><path id="${p}-ch" d="${CHEST_D}"/><path id="${p}-hd" d="${HEAD_D}"/>` +
      `<g id="${p}-torso"><use href="#${p}-pv" transform="${tf(L.P)}"/><use href="#${p}-ch" transform="${tf(L.C)}"/><use href="#${p}-hd" transform="${tf(L.H)}"/></g>` +
      `<clipPath id="${p}-pvc"><use href="#${p}-pv" transform="${tf(L.P)}"/></clipPath>` +
      `<clipPath id="${p}-chc"><use href="#${p}-ch" transform="${tf(L.C)}"/></clipPath>` +
      `<clipPath id="${p}-hdc"><use href="#${p}-hd" transform="${tf(L.H)}"/></clipPath>`,
  )

  out.push(armLayer(L.farArm, 'fa'), legLayer(L.farLeg, 'fl'))
  out.push(
    unionSvg(`${p}-torso`) +
      `<g clip-path="url(#${p}-chc)"><g transform="${tf(L.C)}">${zone('chest')}${strokes(LINES.chest)}</g>` +
      `<use href="#${p}-hd" transform="${tf(L.H)}" style="fill:${BODY}"/></g>` +
      `<g clip-path="url(#${p}-hdc)"><g transform="${tf(L.H)}"><path d="${HAIR_D}" style="fill:${GEAR};stroke:${LINE}" stroke-width="6"/></g></g>` +
      `<g transform="${tf(L.H)}"><path d="${EAR_D}" style="fill:${BODY};stroke:${LINE}" stroke-width="5"/>${strokes(LINES.head)}</g>`,
  )
  out.push(legLayer(L.leg, 'nl'))
  // Le bassin repasse sur la cuisse : pas de couture à la hanche, puis ceinture du short.
  out.push(
    `<g clip-path="url(#${p}-pvc)"><g transform="${tf(L.P)}"><use href="#${p}-pv" style="fill:${BODY}"/>${zone('pelvis')}` +
      `<path d="M -80 -66 C -40 -58 10 -58 60 -66 M -80 -52 C -40 -44 10 -44 60 -53" fill="none" style="stroke:${LINE}" stroke-width="5.5"/></g></g>`,
  )
  if (gear.barbell) {
    const [x, y] = L.arm.grip
    out.push(
      `<g transform="translate(${r1(x)},${r1(y)})"><circle r="60" style="fill:${GEAR_DARK};stroke:${LINE}" stroke-width="${OUT}"/>` +
        `<circle r="45" fill="none" style="stroke:${LINE}" stroke-width="4"/><circle r="22" style="fill:${GEAR};stroke:${LINE}" stroke-width="5"/>` +
        `<circle r="8" style="fill:${BODY};stroke:${LINE}" stroke-width="4"/></g>`,
    )
  }
  const [gx, gy] = [r1(L.arm.grip[0]), r1(L.arm.grip[1])]
  if (gear.plate)
    out.push(
      `<g transform="translate(${gx},${gy})"><circle r="36" style="fill:${GEAR};stroke:${LINE}" stroke-width="${OUT}"/><circle r="22" fill="none" style="stroke:${GEAR_DARK}" stroke-width="5"/></g>`,
    )
  if (gear.wheel)
    out.push(
      `<g transform="translate(${gx},${gy})"><circle r="36" style="fill:${GEAR_DARK};stroke:${LINE}" stroke-width="${OUT}"/><circle r="12" style="fill:${GEAR};stroke:${LINE}" stroke-width="5"/></g>`,
    )
  if (gear.dipBars)
    out.push(
      `<rect x="${r1(gx - 62)}" y="${r1(gy - 4)}" width="124" height="16" rx="8" style="fill:${GEAR};stroke:${LINE}" stroke-width="${OUT}"/>`,
    )
  out.push(armLayer(L.arm, 'na'))
  // Barre fixe vue en bout : par-dessus le poing qui l'enserre.
  if (gear.bar)
    out.push(
      `<circle cx="${gx}" cy="${gy}" r="11" style="fill:${GEAR};stroke:${LINE}" stroke-width="6"/>`,
    )
  return { defs: defs.join(''), body: out.join('') }
}

export type RenderedFigureStep = { label: string; svg: string }

/** Une étape mise en place : emprise, point fixe et dessin. */
export type StepLayout = {
  label: string
  ext: Point[]
  origin: Point
  draw: (prefix: string) => { defs: string; body: string }
}

/** Assemble les étapes dans un cadre (`viewBox`) commun, point fixe aligné. */
export function composeSteps(id: string, steps: StepLayout[]): RenderedFigureStep[] {
  const shifts = steps.map((s): Point => [-s.origin[0], -s.origin[1]])
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  steps.forEach((s, i) => {
    for (const [x, y] of s.ext) {
      x0 = Math.min(x0, x + shifts[i][0])
      x1 = Math.max(x1, x + shifts[i][0])
      y0 = Math.min(y0, y + shifts[i][1])
      y1 = Math.max(y1, y + shifts[i][1])
    }
  })
  const pad = 14
  const viewBox = [x0 - pad, y0 - pad, x1 - x0 + 2 * pad, y1 - y0 + 2 * pad]
    .map(Math.round)
    .join(' ')
  return steps.map((step, i) => {
    const d = step.draw(`ex-${id}-${i + 1}`)
    return {
      label: step.label,
      svg:
        `<svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" preserveAspectRatio="xMidYMid meet"><defs>${d.defs}</defs>` +
        `<g stroke-linejoin="round" stroke-linecap="round" transform="translate(${r1(shifts[i][0])},${r1(shifts[i][1])})">${d.body}</g></svg>`,
    }
  })
}

/** Rend toutes les étapes d'un exercice dans un cadre (`viewBox`) commun. */
export function renderFigureExercise(exercise: FigureExercise): RenderedFigureStep[] {
  const gear = exercise.gear ?? {}
  return composeSteps(
    exercise.id,
    exercise.steps.map((step) => {
      const L = layout(step.pose, gear, exercise.anchor ?? 'feet')
      return {
        label: step.label,
        ext: L.ext,
        origin: L.origin,
        draw: (prefix) => draw(L, prefix, exercise.muscles, gear),
      }
    }),
  )
}
