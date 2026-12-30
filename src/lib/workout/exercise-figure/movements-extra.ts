import type { HeldGear, ProfileMovement } from './movements'
import type { FigureArmPose, FigureLegPose, FigurePose } from './rig'

/**
 * Suite de la bibliothèque de profil : échauffement, cardio sur machine,
 * mobilité, étirements et gymnastique. Angles : voir l'en-tête de `rig.ts`.
 */
const two = (a: FigurePose, b: FigurePose, labels: [string, string]) => [
  { label: labels[0], pose: a },
  { label: labels[1], pose: b },
]
/** Étirement ou maintien : une seule position. */
const hold = (pose: FigurePose, label = 'Maintien') => [{ label, pose }]

const STAND: FigureLegPose = { thigh: 2, shank: -3 }
const SUPINE = { pelvis: -90, chest: -90 }
const KNEES_UP: FigureLegPose = { thigh: 147, shank: 8 }
const KNEELING: FigureLegPose = { thigh: 2, shank: -90, foot: 180 }
/** Jambes tendues au sol, pointes vers le haut. */
const LEGS_FLAT: FigureLegPose = { thigh: 90, shank: 90, foot: -80 }
const OPEN: Partial<FigureArmPose> = { grip: 'open' }
const PALMS: Partial<FigureArmPose> = { hand: 90, grip: 'open' }
const onFloor = (dx = 0, height = 16): FigureArmPose => ({
  reach: { at: [dx, height], frame: 'floor', bend: -1 },
  ...PALMS,
})
const ON_BELLY: FigureArmPose = { reach: { at: [64, -40], frame: 'chest', bend: 1 }, ...OPEN }
const HANG: FigureArmPose = { upper: 3, fore: 8 }
const START = 'Départ'

export const EXTRA_PROFILE_MOVEMENTS = {
  // Cardio sur machine
  rowErg: (): ProfileMovement => ({
    muscles: ['lats', 'quads'],
    gear: { bench: 'seat', cable: [470, 190] },
    anchor: 'hips',
    steps: two(
      { pelvis: 18, chest: 26, head: -10, floor: 150, leg: { thigh: 128, shank: 18, foot: -20 }, arm: { upper: 78, fore: 82 } },
      { pelvis: -14, chest: -18, floor: 150, leg: { thigh: 84, shank: 74, foot: -50 }, arm: { upper: -30, fore: 88 } },
      ['Jambes fléchies', 'Tirage'],
    ),
  }),
  bike: (): ProfileMovement => ({
    muscles: ['quads', 'calves'],
    gear: { bike: true },
    anchor: 'hips',
    steps: two(
      { pelvis: 26, chest: 32, head: -18, floor: 420, leg: { thigh: 74, shank: -14 }, farLeg: { thigh: 28, shank: -8 }, arm: { upper: 40, fore: 66 } },
      { pelvis: 26, chest: 32, head: -18, floor: 420, leg: { thigh: 28, shank: -8 }, farLeg: { thigh: 74, shank: -14 }, arm: { upper: 40, fore: 66 } },
      ['Jambe droite', 'Jambe gauche'],
    ),
  }),
  skiErg: (): ProfileMovement => ({
    muscles: ['lats', 'abs'],
    gear: { cable: [300, 860] },
    steps: two(
      { pelvis: 4, chest: 6, leg: STAND, arm: { upper: 146, fore: 158 } },
      { pelvis: 46, chest: 54, head: -26, leg: { thigh: 30, shank: -16 }, arm: { upper: 4, fore: -14 } },
      ['Bras levés', 'Poussée'],
    ),
  }),
  sledPush: (): ProfileMovement => ({
    muscles: ['quads', 'glutes', 'calves'],
    gear: { props: [{ under: 'hands', w: 110, dx: 50 }] },
    anchor: 'hands',
    steps: two(
      { pelvis: 56, chest: 58, head: -26, leg: { thigh: 66, shank: -44, foot: 34 }, farLeg: { thigh: -34, shank: -62, foot: 48 }, arm: { upper: 74, fore: 78, ...PALMS, hand: 60 } },
      { pelvis: 56, chest: 58, head: -26, leg: { thigh: -34, shank: -62, foot: 48 }, farLeg: { thigh: 66, shank: -44, foot: 34 }, arm: { upper: 74, fore: 78, ...PALMS, hand: 60 } },
      ['Pas droit', 'Pas gauche'],
    ),
  }),
  wallBall: (): ProfileMovement => ({
    muscles: ['quads', 'deltoids'],
    gear: { plate: true },
    steps: two(
      { pelvis: 32, chest: 22, head: -14, leg: { thigh: 86, shank: -28 }, arm: { reach: { at: [74, -128], frame: 'chest', bend: -1 } } },
      { leg: { thigh: 2, shank: -3, foot: 20 }, arm: { upper: 160, fore: 166 } },
      ['Squat', 'Lancer'],
    ),
  }),

  // Dos, bras, épaules
  invertedRow: (): ProfileMovement => ({
    muscles: ['lats', 'biceps'],
    gear: { bar: true },
    anchor: 'hands',
    steps: two(
      { pelvis: -72, leg: { thigh: 72, shank: 72, foot: -60 }, arm: { upper: 178, fore: 180 } },
      { pelvis: -54, leg: { thigh: 54, shank: 54, foot: -44 }, arm: { upper: 4, fore: 150 } },
      ['Bras tendus', 'Tirage'],
    ),
  }),
  chestSupportedRow: (gear: HeldGear): ProfileMovement => ({
    muscles: ['lats', 'traps'],
    gear: { ...(gear === 'barbell' ? { barbell: true } : { dumbbell: true }), bench: 'prone' },
    steps: two(
      { pelvis: 52, chest: 52, head: -16, leg: { thigh: -34, shank: -46, foot: 40 }, arm: { upper: 2, fore: 2 } },
      { pelvis: 52, chest: 52, head: -16, leg: { thigh: -34, shank: -46, foot: 40 }, arm: { upper: -58, fore: 12 } },
      ['Bras tendus', 'Tirage'],
    ),
  }),
  renegadeRow: (gear: HeldGear): ProfileMovement => ({
    muscles: ['lats', 'abs'],
    gear: gear === 'kettlebell' ? { kettlebell: true } : { dumbbell: true, dumbbellAngle: 0 },
    steps: two(
      { pelvis: 66, head: -18, leg: { thigh: -66, shank: -66, foot: 55 }, arm: { reach: { at: [6, 44], frame: 'floor', bend: -1 } } },
      { pelvis: 66, head: -18, leg: { thigh: -66, shank: -66, foot: 55 }, arm: { upper: -62, fore: 10 }, farArm: { reach: { at: [6, 44], frame: 'floor', bend: -1 } } },
      [START, 'Tirage'],
    ),
  }),
  concentrationCurl: (): ProfileMovement => ({
    muscles: ['biceps'],
    gear: { dumbbell: true, bench: 'seat' },
    steps: two(
      { pelvis: 36, chest: 46, head: -10, leg: { thigh: 86, shank: -4 }, arm: { upper: 6, fore: 10 } },
      { pelvis: 36, chest: 46, head: -10, leg: { thigh: 86, shank: -4 }, arm: { upper: 6, fore: 128 } },
      ['Position basse', 'Position haute'],
    ),
  }),
  handstandPushUp: (): ProfileMovement => ({
    muscles: ['deltoids', 'triceps'],
    anchor: 'hands',
    steps: two(
      { pelvis: 178, chest: 178, floor: 640, leg: { thigh: -178, shank: -178, foot: 80 }, arm: { upper: 2, fore: 0, ...PALMS } },
      { pelvis: 176, chest: 172, floor: 500, leg: { thigh: -178, shank: -178, foot: 80 }, arm: { upper: 62, upperK: 0.8, fore: 0, ...PALMS } },
      ['Position haute', 'Position basse'],
    ),
  }),

  // Gainage et gymnastique
  deadBug: (gear: HeldGear): ProfileMovement => ({
    muscles: ['abs'],
    gear: gear === 'dumbbell' ? { dumbbell: true, dumbbellAngle: 0 } : {},
    anchor: 'hips',
    steps: two(
      { ...SUPINE, leg: { thigh: 178, shank: 92, foot: -80 }, arm: { upper: 176, fore: 178, ...OPEN } },
      { ...SUPINE, leg: { thigh: 102, shank: 100, foot: -86 }, farLeg: { thigh: 178, shank: 92, foot: -80 }, arm: { upper: 176, fore: 178, ...OPEN }, farArm: { upper: 254, fore: 258 } },
      [START, 'Extension'],
    ),
  }),
  reversePlank: (): ProfileMovement => ({
    muscles: ['glutes', 'triceps'],
    steps: hold({ pelvis: -62, head: 10, leg: { thigh: 62, shank: 62, foot: -40 }, arm: { reach: { at: [-10, 16], frame: 'floor', bend: 1 }, ...PALMS } }),
  }),
  lSit: (): ProfileMovement => ({
    muscles: ['abs', 'quads'],
    gear: { dipBars: true },
    anchor: 'hands',
    steps: hold({ leg: { thigh: 90, shank: 90, foot: -60 }, arm: { upper: -4, fore: 2 } }),
  }),
  frontLeverTuck: (): ProfileMovement => ({
    muscles: ['lats', 'abs'],
    gear: { bar: true },
    anchor: 'hands',
    steps: hold({ pelvis: -84, chest: -88, leg: { thigh: 206, shank: 100, foot: -60 }, arm: { upper: 156, fore: 160 } }),
  }),

  // Mobilité
  catCow: (): ProfileMovement => ({
    muscles: ['lowerBack', 'abs'],
    anchor: 'knees',
    steps: two(
      { pelvis: 72, chest: 106, head: 26, leg: KNEELING, arm: onFloor() },
      { pelvis: 104, chest: 76, head: -34, leg: KNEELING, arm: onFloor() },
      ['Dos rond', 'Dos creux'],
    ),
  }),
  childPose: (): ProfileMovement => ({
    muscles: ['lowerBack', 'lats'],
    anchor: 'knees',
    steps: hold({ pelvis: 92, chest: 102, head: 0, leg: { thigh: 62, shank: -90, foot: 180 }, arm: { reach: { at: [230, 16], frame: 'floor', bend: -1 }, ...PALMS } }),
  }),
  breathing: (): ProfileMovement => ({
    muscles: ['abs'],
    anchor: 'hips',
    steps: hold({ ...SUPINE, head: 6, leg: KNEES_UP, arm: ON_BELLY }, 'Mains sur le ventre'),
  }),
  rollDown: (): ProfileMovement => ({
    muscles: ['hamstrings', 'lowerBack'],
    steps: two(
      { leg: STAND, arm: HANG },
      { pelvis: 86, chest: 124, head: 24, leg: { thigh: 4, shank: -6 }, arm: { upper: 2, fore: 4, ...OPEN } },
      ['Debout', 'Déroulé'],
    ),
  }),
  legSwing: (): ProfileMovement => ({
    muscles: ['glutes', 'quads'],
    anchor: 'hips',
    steps: two(
      { leg: { thigh: 58, shank: 50, foot: -20 }, farLeg: { ...STAND, foot: 0 }, arm: { upper: -20, fore: 4, ...OPEN } },
      { pelvis: 8, leg: { thigh: -34, shank: -48, foot: 40 }, farLeg: { ...STAND, foot: 0 }, arm: { upper: 26, fore: 44, ...OPEN } },
      ['Devant', 'Derrière'],
    ),
  }),

  // Étirements
  hipFlexorStretch: (): ProfileMovement => ({
    muscles: ['quads', 'glutes'],
    anchor: 'hips',
    steps: hold({ pelvis: 0, chest: -4, leg: { thigh: 84, shank: -8 }, farLeg: { thigh: -36, shank: -90, foot: 180 }, arm: { reach: { at: [120, -30], frame: 'pelvis', bend: 1 }, ...OPEN } }),
  }),
  pigeonStretch: (): ProfileMovement => ({
    muscles: ['glutes'],
    anchor: 'hips',
    steps: hold({ pelvis: 20, chest: 16, leg: { thigh: 88, shank: -80, foot: 160 }, farLeg: { thigh: -82, shank: -88, foot: 170 }, arm: { reach: { at: [110, 16], frame: 'floor', bend: -1 }, ...PALMS } }),
  }),
  kneeToChest: (): ProfileMovement => ({
    muscles: ['glutes', 'lowerBack'],
    anchor: 'hips',
    steps: hold({ ...SUPINE, head: 4, leg: { thigh: 218, shank: 74, foot: -50 }, farLeg: LEGS_FLAT, arm: { reach: { at: [165, 70], frame: 'chest', bend: -1 } } }),
  }),
  lyingHamstringStretch: (): ProfileMovement => ({
    muscles: ['hamstrings'],
    anchor: 'hips',
    steps: hold({ ...SUPINE, head: 4, leg: { thigh: 188, shank: 184, foot: -180 }, farLeg: LEGS_FLAT, arm: { upper: 128, fore: 134 } }),
  }),
  seatedForwardFold: (): ProfileMovement => ({
    muscles: ['hamstrings', 'lowerBack'],
    anchor: 'hips',
    steps: hold({ pelvis: 34, chest: 58, head: -6, leg: LEGS_FLAT, arm: { upper: 76, fore: 80, ...OPEN } }),
  }),
  quadStretch: (): ProfileMovement => ({
    muscles: ['quads'],
    anchor: 'hips',
    steps: hold({ leg: { thigh: -6, shank: -152, foot: 60 }, farLeg: { ...STAND, foot: 0 }, arm: { upper: -36, fore: -22 }, farArm: { upper: 20, fore: 40, ...OPEN } }),
  }),
  calfStretch: (): ProfileMovement => ({
    muscles: ['calves'],
    gear: { props: [{ under: 'hands', w: 30, dx: 46, rise: 190 }] },
    steps: hold({ pelvis: 18, chest: 20, leg: { thigh: -20, shank: -22 }, farLeg: { thigh: 52, shank: -22 }, arm: { upper: 82, fore: 92, hand: 150, grip: 'open' } }),
  }),
} satisfies Record<string, (gear: HeldGear) => ProfileMovement>
