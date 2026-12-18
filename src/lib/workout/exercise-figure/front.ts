/**
 * Figure vue de face, pour les mouvements illisibles de profil (élévations
 * latérales, écartés, abductions, gainage latéral…). Même trait et mêmes
 * variables CSS que le modèle de profil (`rig.ts`).
 *
 * Angles (degrés), relatifs au corps : 0 = le long du corps vers les pieds,
 * 90 = à l'horizontale vers l'extérieur, 180 = vers la tête ; négatif = vers
 * l'axe du corps. `arm` / `leg` décrivent le côté droit de l'écran ; le côté
 * gauche est symétrique sauf `leftArm` / `leftLeg`.
 */
import {
  FRONT_BOXES,
  FRONT_JOINTS as J,
  FRONT_MUSCLE_SHAPES,
  FRONT_REST,
  FRONT_SHAPES,
  type FrontSegment,
} from './front-shapes'
import {
  BODY,
  GEAR,
  GEAR_DARK,
  LINE,
  MUSCLE,
  OUT,
  at,
  composeSteps,
  dumbbellSvg,
  r1,
  scalePathY,
  strokes,
  tf,
  unionSvg,
  type Frame,
  type Point,
  type RenderedFigureStep,
  type Stroke,
} from './rig'

export type FrontMuscle =
  | 'deltoids'
  | 'traps'
  | 'pecs'
  | 'abs'
  | 'obliques'
  | 'biceps'
  | 'forearms'
  | 'quads'
  | 'adductors'
  | 'abductors'
  | 'calves'

export type FrontArmPose = {
  upper: number
  /** Par défaut : dans l'axe du bras. */
  fore?: number
  /** Raccourci de perspective (membre pointé vers le spectateur). */
  upperK?: number
  foreK?: number
  /** Par défaut : dans l'axe de l'avant-bras. */
  hand?: number
}

export type FrontLegPose = {
  thigh: number
  /** Par défaut : dans l'axe de la cuisse. */
  shank?: number
  thighK?: number
  shankK?: number
  foot?: number
}

export type FrontPose = {
  /** Rotation de tout le corps (-90 = couché sur le côté, tête à gauche). */
  roll?: number
  /** Inclinaison latérale du bassin, puis du buste (défaut : celle du bassin). */
  pelvis?: number
  chest?: number
  head?: number
  shrug?: number
  arm: FrontArmPose
  leftArm?: Partial<FrontArmPose>
  leg: FrontLegPose
  leftLeg?: Partial<FrontLegPose>
}

export type FrontGear = {
  /** end : haltère vu en bout ; side : vu de côté, en travers de la main. */
  dumbbell?: 'end' | 'side'
  /** Poulies [x depuis le point fixe, hauteur au-dessus du sol] : main droite, puis gauche. */
  cables?: [number, number][]
  /** Élastique tendu entre les deux mains. */
  band?: boolean
  /** Machine assise : assise et dossier. */
  seat?: boolean
  /** Banc sous le dos (figure allongée, vue de dessus). */
  bench?: boolean
}

export type FrontAnchor = 'feet' | 'leftFoot' | 'hips'

export type FrontExercise = {
  id: string
  muscles: FrontMuscle[]
  gear?: FrontGear
  /** Point fixe entre les étapes (défaut : milieu des pieds). */
  anchor?: FrontAnchor
  steps: { label: string; pose: FrontPose }[]
}

// ── Anatomie ───────────────────────────────────────────────────────────────
// Contours et zones musculaires : silhouette de face de l'app (`HumanBodySvg`),
// découpée en segments articulés par scripts/generate-exercise-figure-front.mjs.

const HEAD_H = -J.headTop
const SKULL = J.skullHalfWidth
/** Menton, dans le repère de la tête (le cou passe derrière la mâchoire). */
const CHIN = -HEAD_H * 0.1
const face = (u: number, v: number): Point => [u * SKULL, J.headTop + v * (HEAD_H + CHIN)]
const HAIR_D = (() => {
  const p = (u: number, v: number) => face(u, v).map(r1).join(' ')
  return `M ${p(-1.6, -0.2)} L ${p(1.6, -0.2)} L ${p(1.6, 0.42)} L ${p(0.98, 0.42)} C ${p(0.96, 0.3)} ${p(0.86, 0.24)} ${p(0.7, 0.2)} C ${p(0.25, 0.15)} ${p(-0.25, 0.15)} ${p(-0.7, 0.2)} C ${p(-0.86, 0.24)} ${p(-0.96, 0.3)} ${p(-0.98, 0.42)} L ${p(-1.6, 0.42)} Z`
})()
const stroke = (pts: [number, number][], w: number, map = (q: [number, number]) => q as Point) =>
  [...pts.flatMap((q) => map(q)), w] as unknown as Stroke
const mirror = (list: Stroke[]): Stroke[] =>
  list.flatMap((s) => {
    const m = [...s] as Stroke
    for (const i of [0, 2, 4, 6] as const) m[i] = -s[i]
    return [s, m]
  })
const onFace = (pts: [number, number][], w: number) => stroke(pts, w, ([u, v]) => face(u, v))

const FRONT_LINES = {
  // Visage neutre : sourcils droits et bouche à plat, rien d'autre.
  head: [
    ...mirror([
      onFace(
        [
          [0.74, 0.47],
          [0.58, 0.465],
          [0.42, 0.465],
          [0.26, 0.47],
        ],
        3.6,
      ),
    ]),
    onFace(
      [
        [-0.2, 0.84],
        [-0.07, 0.84],
        [0.07, 0.84],
        [0.2, 0.84],
      ],
      3.2,
    ),
  ],
  chest: mirror([
    // Clavicule.
    [78, -212, 56, -216, 32, -216, 8, -224, 4],
  ]),
  pelvis: mirror([
    // Pli de l'aine, du haut de la hanche à l'entrejambe.
    [J.hipOut[0] - 2, J.hipOut[1] + 2, 52, -4, 26, 30, 4, J.crotch[1] - 2, 4],
  ]),
  thigh: [
    // Ourlet du short.
    [-52, 96, -22, 104, 22, 104, 56, 94, 5],
  ],
  shank: [
    // Rotule, puis crête du tibia.
    [-17, -14, -12, 6, 12, 6, 17, -14, 4],
    [4, 30, 8, 76, 6, 122, 2, 160, 3.5],
  ],
} satisfies Partial<Record<FrontSegment, Stroke[]>>

/** Reliefs toujours dessinés au trait (les autres muscles n'apparaissent que ciblés). */
const RELIEF: FrontMuscle[] = ['pecs', 'abs', 'deltoids']
const zonesOf = (muscle: FrontMuscle) => FRONT_MUSCLE_SHAPES[muscle] ?? []
/** Le short masque les reliefs du bassin : seuls les muscles ciblés s'y dessinent. */
const hasRelief = (seg: FrontSegment) => seg !== 'pelvis'

// ── Mise en place ──────────────────────────────────────────────────────────

type ArmLayout = {
  U: Frame
  F: Frame
  H: Frame
  grip: Point
  kU: number
  kF: number
  /** Écart du bras par rapport à la pose d'origine de la silhouette. */
  swing: number
}
type LegLayout = { T: Frame; S: Frame; F: Frame; ankle: Point; kT: number; kS: number }
type Layout = {
  P: Frame
  C: Frame
  H: Frame
  arms: [ArmLayout, ArmLayout]
  legs: [LegLayout, LegLayout]
  ground: number
  origin: Point
  ext: Point[]
  back: string
}

function layout(pose: FrontPose, gear: FrontGear, anchor: FrontAnchor): Layout {
  const ext: Point[] = []
  const grow = (f: Frame, seg: FrontSegment, k = 1) => {
    const [x0, y0, x1, y1] = FRONT_BOXES[seg]
    ext.push(at(f, [x0, y0 * k]), at(f, [x1, y0 * k]), at(f, [x0, y1 * k]), at(f, [x1, y1 * k]))
  }
  const roll = pose.roll ?? 0
  const P: Frame = { x: 0, y: 0, rot: roll + (pose.pelvis ?? 0) }
  const lumbar = at(P, J.lumbar)
  const C: Frame = { x: lumbar[0], y: lumbar[1], rot: roll + (pose.chest ?? pose.pelvis ?? 0) }
  const neck = at(C, J.neck)
  const H: Frame = { x: neck[0], y: neck[1], rot: C.rot + (pose.head ?? 0) }
  grow(P, 'pelvis')
  grow(C, 'chest')
  grow(H, 'head')

  const frame = (o: Point, angle: number, left: boolean): Frame => ({
    x: o[0],
    y: o[1],
    rot: left ? roll + angle : roll - angle,
    flip: left,
  })
  const legOf = (spec: FrontLegPose, left: boolean): LegLayout => {
    const kT = spec.thighK ?? 1
    const kS = spec.shankK ?? 1
    const shank = spec.shank ?? spec.thigh
    const T = frame(at(P, [left ? -J.hip[0] : J.hip[0], J.hip[1]]), spec.thigh, left)
    const S = frame(at(T, [0, J.thighLength * kT]), shank, left)
    const ankle = at(S, [0, J.shankLength * kS])
    const F = frame(ankle, spec.foot ?? (Math.abs(shank) > 25 ? shank : 0), left)
    grow(T, 'thigh', kT)
    grow(S, 'shank', kS)
    grow(F, 'foot')
    return { T, S, F, ankle, kT, kS }
  }
  const armOf = (spec: FrontArmPose, left: boolean): ArmLayout => {
    const kU = spec.upperK ?? 1
    const kF = spec.foreK ?? 1
    const fore = spec.fore ?? spec.upper
    const sx = left ? -J.shoulder[0] : J.shoulder[0]
    const U = frame(at(C, [sx, J.shoulder[1] - (pose.shrug ?? 0)]), spec.upper, left)
    const F = frame(at(U, [0, J.upperLength * kU]), fore, left)
    const Hn = frame(at(F, [0, J.foreLength * kF]), spec.hand ?? fore, left)
    grow(U, 'upper', kU)
    grow(F, 'fore', kF)
    grow(Hn, 'hand')
    return { U, F, H: Hn, grip: at(Hn, J.grip), kU, kF, swing: spec.upper - FRONT_REST.upper }
  }
  const legs: [LegLayout, LegLayout] = [
    legOf(pose.leg, false),
    legOf({ ...pose.leg, ...pose.leftLeg }, true),
  ]
  const arms: [ArmLayout, ArmLayout] = [
    armOf(pose.arm, false),
    armOf({ ...pose.arm, ...pose.leftArm }, true),
  ]
  // Sol : point le plus bas du corps (debout, assis ou couché).
  const ground = Math.max(...ext.map((q) => q[1]))

  const around = (c: Point, r: number) => ext.push([c[0] - r, c[1] - r], [c[0] + r, c[1] + r])
  if (gear.dumbbell) arms.forEach((a) => around(a.grip, gear.dumbbell === 'end' ? 44 : 66))

  const origin: Point =
    anchor === 'hips'
      ? [P.x, ground]
      : anchor === 'leftFoot'
        ? [legs[1].ankle[0], ground]
        : [(legs[0].ankle[0] + legs[1].ankle[0]) / 2, ground]

  const rect = (x: number, y: number, w: number, h: number, fill: string, rx = 9) => {
    ext.push([x, y], [x + w, y + h])
    return `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" rx="${rx}" style="fill:${fill};stroke:${LINE}" stroke-width="${OUT}"/>`
  }
  let back = ''
  if (gear.bench) {
    const a = at(P, [-104, -470])
    const b = at(P, [104, 90])
    ext.push(a, b)
    back += `<g transform="${tf(P)}"><rect x="-104" y="-470" width="208" height="560" rx="12" style="fill:${GEAR_DARK};stroke:${LINE}" stroke-width="${OUT}"/><rect x="-92" y="-458" width="7" height="536" rx="3" style="fill:${LINE}"/></g>`
  }
  if (gear.seat) {
    back +=
      rect(-122, -330, 244, 380, GEAR_DARK) +
      rect(-12, 92, 24, ground - 100, BODY, 3) +
      rect(-74, ground - 14, 148, 14, BODY, 3) +
      rect(-128, 58, 256, 34, GEAR_DARK)
  }
  ;(gear.cables ?? []).forEach((cable, i) => {
    const pulley: Point = [origin[0] + cable[0], ground - cable[1]]
    const g = arms[i].grip
    ext.push([pulley[0] - 24, pulley[1] - 24], [pulley[0] + 24, pulley[1] + 24])
    back +=
      `<path d="M ${r1(pulley[0])} ${r1(pulley[1])} L ${r1(g[0])} ${r1(g[1])}" fill="none" style="stroke:${LINE}" stroke-width="4.5"/>` +
      `<circle cx="${r1(pulley[0])}" cy="${r1(pulley[1])}" r="16" style="fill:${GEAR};stroke:${LINE}" stroke-width="6"/><circle cx="${r1(pulley[0])}" cy="${r1(pulley[1])}" r="4" style="fill:${LINE}"/>`
  })

  return { P, C, H, arms, legs, ground, origin, ext, back }
}

// ── Rendu ──────────────────────────────────────────────────────────────────

type Part = { id: string; seg: FrontSegment; f: Frame; k: number; swing?: number }

function draw(L: Layout, p: string, muscles: FrontMuscle[], gear: FrontGear) {
  /** Reliefs au trait et muscles ciblés en aplat, dans le repère du segment. */
  const zones = (seg: FrontSegment, k: number, swing = 0) => {
    const shown = [...RELIEF.filter((m) => hasRelief(seg) && !muscles.includes(m)), ...muscles]
    return shown
      .flatMap((m) =>
        zonesOf(m)
          .filter((z) => z.seg === seg)
          .map((z) => {
            const path = `<path d="${scalePathY(z.d, k)}" style="fill:${muscles.includes(m) ? MUSCLE : 'none'};stroke:${LINE}" stroke-width="4"/>`
            // Le deltoïde reste attaché à l'épaule : il ne suit le bras qu'à moitié.
            return m === 'deltoids' && swing
              ? `<g transform="rotate(${r1(swing / 2)})">${path}</g>`
              : path
          }),
      )
      .join('')
  }
  /** Zones générées pour le côté droit seulement : membres (miroir par le repère). */
  const lines = (seg: FrontSegment, k: number) =>
    seg in FRONT_LINES ? strokes(FRONT_LINES[seg as keyof typeof FRONT_LINES], k) : ''

  const body: Part[] = [
    { id: 'pv', seg: 'pelvis', f: L.P, k: 1 },
    { id: 'ch', seg: 'chest', f: L.C, k: 1 },
    { id: 'hd', seg: 'head', f: L.H, k: 1 },
  ]
  L.legs.forEach((l, i) => {
    const s = i ? 'l' : 'r'
    body.push(
      { id: `${s}t`, seg: 'thigh', f: l.T, k: l.kT },
      { id: `${s}s`, seg: 'shank', f: l.S, k: l.kS },
      { id: `${s}f`, seg: 'foot', f: l.F, k: 1 },
    )
  })
  const arms: Part[][] = L.arms.map((a, i) => {
    const s = i ? 'l' : 'r'
    return [
      { id: `${s}u`, seg: 'upper', f: a.U, k: a.kU, swing: a.swing },
      { id: `${s}w`, seg: 'fore', f: a.F, k: a.kF },
      { id: `${s}h`, seg: 'hand', f: a.H, k: 1 },
    ]
  })
  const all = [...body, ...arms.flat()]
  const ref = (q: Part, style = '') => `<use href="#${p}-${q.id}" transform="${tf(q.f)}"${style}/>`
  const group = (id: string, parts: Part[]) =>
    `<g id="${p}-${id}">${parts.map((q) => ref(q)).join('')}</g>`
  const defs: string[] = [
    all
      .map((q) => `<path id="${p}-${q.id}" d="${scalePathY(FRONT_SHAPES[q.seg], q.k)}"/>`)
      .join('') +
      group('all', all) +
      arms.map((parts, i) => group(i ? 'arml' : 'armr', parts)).join('') +
      arms.map((parts, i) => group(i ? 'forel' : 'forer', parts.slice(1))).join('') +
      // Le deltoïde déborde sur le buste : ses reliefs ne s'arrêtent pas à la découpe du bras.
      all
        .map(
          (q) =>
            `<clipPath id="${p}-${q.id}c">${ref(q)}${q.seg === 'upper' ? ref(body[1]) : ''}</clipPath>`,
        )
        .join('') +
      // Trait du bras : à partir de l'aisselle seulement, l'épaule se fond dans le buste ;
      // trait de l'avant-bras : au-delà du coude, sans anneau sur l'articulation.
      L.arms
        .map((a, i) => {
          const side = i ? 'l' : 'r'
          const below = (id: string, y: number, f: Frame) =>
            `<clipPath id="${p}-${id}o"><rect x="-600" y="${r1(y)}" width="1200" height="1200" transform="${tf(f)}"/></clipPath>`
          return below(`arm${side}`, ARMPIT * a.kU, a.U) + below(`fore${side}`, ELBOW * a.kF, a.F)
        })
        .join(''),
  ]
  const fill = (q: Part) => ref(q, ` style="fill:${BODY}"`)
  const inside = (q: Part, inner: string) =>
    inner ? `<g clip-path="url(#${p}-${q.id}c)"><g transform="${tf(q.f)}">${inner}</g></g>` : ''
  const detail = (q: Part) => inside(q, zones(q.seg, q.k, q.swing) + lines(q.seg, q.k))
  const part = (id: string) => all.find((q) => q.id === id)!

  const outline = (id: string) =>
    `<g clip-path="url(#${p}-${id}o)"><use href="#${p}-${id}" style="fill:${LINE};stroke:${LINE}" stroke-width="${OUT * 2}"/></g>`

  // Silhouette entière : un seul contour, sans couture aux articulations.
  const out: string[] = [L.back, unionSvg(`${p}-all`)]
  for (const s of ['r', 'l']) out.push(detail(part(`${s}t`)), detail(part(`${s}s`)))
  out.push(
    // Le bassin (short) repasse sur le haut des cuisses.
    fill(part('pv')),
    inside(
      part('pv'),
      zones('pelvis', 1) +
        `<path d="M -120 ${WAIST} C -40 ${WAIST + 7} 40 ${WAIST + 7} 120 ${WAIST} M -120 ${WAIST + 13} C -40 ${WAIST + 20} 40 ${WAIST + 20} 120 ${WAIST + 13}" fill="none" style="stroke:${LINE}" stroke-width="5"/>` +
        lines('pelvis', 1),
    ),
  )
  // Bras, puis buste : le pectoral passe sur l'épaule (le deltoïde se glisse dessous).
  L.arms.forEach((_, i) => {
    const id = i ? 'arml' : 'armr'
    out.push(outline(id), fill(arms[i][0]), detail(arms[i][0]))
  })
  out.push(
    detail(part('ch')),
    fill(part('hd')),
    inside(
      part('hd'),
      `<path d="${HAIR_D}" style="fill:${GEAR};stroke:${LINE}" stroke-width="5"/>`,
    ),
    `<g transform="${tf(L.H)}">${lines('head', 1)}${[-1, 1]
      .map((side) => {
        const [x, y] = face(side * 0.48, 0.585)
        return `<circle cx="${r1(x)}" cy="${r1(y)}" r="3.6" style="fill:${LINE}"/>`
      })
      .join('')}</g>`,
  )
  // Avant-bras et mains : par-dessus le buste.
  L.arms.forEach((a, i) => {
    const id = i ? 'forel' : 'forer'
    const [gx, gy] = [r1(a.grip[0]), r1(a.grip[1])]
    if (gear.dumbbell === 'side')
      out.push(`<g transform="translate(${gx},${gy}) rotate(${r1(a.H.rot)})">${dumbbellSvg()}</g>`)
    out.push(
      outline(id),
      `<use href="#${p}-${id}" style="fill:${BODY}"/>`,
      detail(arms[i][1]),
      detail(arms[i][2]),
    )
    if (gear.dumbbell === 'end')
      out.push(
        `<g transform="translate(${gx},${gy})"><circle r="34" style="fill:${GEAR_DARK};stroke:${LINE}" stroke-width="${OUT}"/><circle r="19" style="fill:${GEAR};stroke:${LINE}" stroke-width="5"/><circle r="6" style="fill:${LINE}"/></g>`,
      )
  })
  // Élastique : devant le buste, tendu d'une main à l'autre.
  if (gear.band) {
    const [a, b] = [L.arms[0].grip, L.arms[1].grip]
    const d = `M ${r1(a[0])} ${r1(a[1])} L ${r1(b[0])} ${r1(b[1])}`
    out.push(
      `<path d="${d}" fill="none" style="stroke:${LINE}" stroke-width="15"/><path d="${d}" fill="none" style="stroke:${GEAR}" stroke-width="7"/>`,
    )
  }
  return { defs: defs.join(''), body: out.join('') }
}

/** Hauteur de l'aisselle sous l'articulation de l'épaule (repère du bras). */
const ARMPIT = 50
/** Début du trait de l'avant-bras sous le coude (repère de l'avant-bras). */
const ELBOW = 14
/** Ceinture du short (repère du bassin). */
const WAIST = -44

/** Rend toutes les étapes d'un exercice vu de face dans un cadre commun. */
export function renderFrontExercise(exercise: FrontExercise): RenderedFigureStep[] {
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
