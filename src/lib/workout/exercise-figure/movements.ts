import type { FigureArmPose, FigureExercise, FigureGear, FigureLegPose, FigurePose } from './rig'
import { renderFigureExercise, type RenderedFigureStep } from './rig'
import { renderFrontExercise } from './front'
import { EXTRA_PROFILE_MOVEMENTS } from './movements-extra'
import { FRONT_MOVEMENTS, type FrontMovement } from './front-movements'

/**
 * Bibliothèque de mouvements : une entrée par famille (« curl », « squat »,
 * « tirage vertical »…), déclinée selon la charge tenue. Les exercices du
 * catalogue y sont rattachés par nom dans `catalog.ts`.
 *
 * Angles : voir l'en-tête de `rig.ts`.
 */

/** Charge tenue en main, déduite du nom ou de l'équipement de la fiche. */
export type HeldGear = 'dumbbell' | 'barbell' | 'kettlebell' | 'cable' | 'none'

export type ProfileMovement = Omit<FigureExercise, 'id'>
export type Movement = ProfileMovement | FrontMovement

type Step = { label: string; pose: FigurePose }

const HIGH = 'Position haute'
const LOW = 'Position basse'
const START = 'Départ'
const END = 'Contraction'

// ── Postures de base ───────────────────────────────────────────────────────

const STAND: FigureLegPose = { thigh: 2, shank: -3 }
const HANG: FigureArmPose = { upper: 3, fore: 8 }
const OVERHEAD: FigureArmPose = { upper: 176, fore: 180 }
/** Assis sur un banc, pieds au sol. */
const SEATED: FigureLegPose = { thigh: 86, shank: -4 }
const ON_BENCH: FigureLegPose = { thigh: 82, shank: -6 }
/** Allongé au sol, genoux fléchis, pieds à plat. */
const KNEES_UP: FigureLegPose = { thigh: 147, shank: 8 }
/** À genoux, dessus du pied au sol. */
const KNEELING: FigureLegPose = { thigh: 2, shank: -90, foot: 180 }
const BAR_ON_TRAPS: FigureArmPose = { reach: { at: [-44, -196], frame: 'chest', bend: 1 } }
/** Barre ou charge tenue devant les clavicules. */
const FRONT_RACK: FigureArmPose = { reach: { at: [62, -168], frame: 'chest', bend: -1 } }
const GOBLET: FigureArmPose = { reach: { at: [74, -128], frame: 'chest', bend: -1 } }
/** Bras repliés sur la poitrine, selon l'inclinaison du buste (crunchs, relevés de buste). */
const armsCrossed = (lean: number): FigureArmPose => ({
  upper: 10 - lean * 0.78,
  fore: 150 - lean * 0.9,
})
const PALMS_DOWN: Partial<FigureArmPose> = { hand: 90, grip: 'open' }
const floorHands = (dx = 6, height = 16): FigureArmPose => ({
  reach: { at: [dx, height], frame: 'floor', bend: -1 },
  ...PALMS_DOWN,
})

const HINGE = { pelvis: 62, chest: 68, head: -30, leg: { thigh: 14, shank: -4 } }
const BENT_OVER = { pelvis: 55, chest: 62, head: -30, leg: { thigh: 22, shank: -12 } }
const DEADLIFT_START = { pelvis: 50, chest: 56, head: -30, leg: { thigh: 55, shank: -18 } }
const SQUAT_BOTTOM = { pelvis: 38, chest: 32, head: -22, leg: { thigh: 84, shank: -26 } }
const SUPINE = { pelvis: -90, chest: -90 }
const PRONE = { pelvis: 90, chest: 90 }
const ALL_FOURS = { pelvis: 88, chest: 88, head: -25 }

const held = (gear: HeldGear): FigureGear =>
  gear === 'dumbbell'
    ? { dumbbell: true }
    : gear === 'barbell'
      ? { barbell: true }
      : gear === 'kettlebell'
        ? { kettlebell: true }
        : {}
/** Charge tenue, ou poulie si l'exercice se fait au câble. */
const heldOrCable = (gear: HeldGear, cable: [number, number]): FigureGear =>
  gear === 'cable' ? { cable } : held(gear)
const two = (a: FigurePose, b: FigurePose, labels: [string, string] = [LOW, HIGH]): Step[] => [
  { label: labels[0], pose: a },
  { label: labels[1], pose: b },
]
const standing = (arm: FigureArmPose, extra: Partial<FigurePose> = {}): FigurePose => ({
  leg: STAND,
  arm,
  ...extra,
})

// ── Mouvements ─────────────────────────────────────────────────────────────

const PROFILE_MOVEMENTS = {
  // Bras
  curl: (gear: HeldGear): ProfileMovement => ({
    muscles: ['biceps'],
    gear: heldOrCable(gear, [230, 30]),
    steps: two(standing(HANG), standing({ upper: 8, fore: 142 })),
  }),
  inclineCurl: (): ProfileMovement => ({
    muscles: ['biceps'],
    gear: { dumbbell: true, bench: 'incline' },
    steps: two(
      { pelvis: -40, chest: -42, leg: SEATED, arm: { upper: -6, fore: 2 } },
      { pelvis: -40, chest: -42, leg: SEATED, arm: { upper: -6, fore: 138 } },
    ),
  }),
  pushdown: (): ProfileMovement => ({
    muscles: ['triceps'],
    gear: { cable: [150, 790] },
    steps: two(
      standing({ upper: 8, fore: 128 }, { pelvis: 8, chest: 12 }),
      standing({ upper: 6, fore: 12 }, { pelvis: 8, chest: 12 }),
      [START, END],
    ),
  }),
  overheadExtension: (gear: HeldGear): ProfileMovement => ({
    muscles: ['triceps'],
    gear: gear === 'cable' ? { cable: [-170, 60] } : held(gear === 'none' ? 'dumbbell' : gear),
    steps: two(standing({ upper: 168, fore: -34 }), standing({ upper: 174, fore: 178 })),
  }),
  kickback: (gear: HeldGear): ProfileMovement => ({
    muscles: ['triceps'],
    gear: heldOrCable(gear === 'none' ? 'dumbbell' : gear, [260, 60]),
    steps: two(
      { ...BENT_OVER, arm: { upper: -78, fore: 2 } },
      { ...BENT_OVER, arm: { upper: -78, fore: -76 } },
      [START, END],
    ),
  }),
  skullCrusher: (gear: HeldGear): ProfileMovement => ({
    muscles: ['triceps'],
    gear: { ...held(gear === 'none' ? 'barbell' : gear), bench: 'flat' },
    steps: two(
      { ...SUPINE, leg: ON_BENCH, arm: { upper: 170, fore: -82 } },
      { ...SUPINE, leg: ON_BENCH, arm: { upper: 176, fore: 180 } },
    ),
  }),
  dip: (): ProfileMovement => ({
    muscles: ['triceps', 'pecs'],
    gear: { dipBars: true },
    anchor: 'hands',
    steps: two(
      { leg: { thigh: 8, shank: -55 }, arm: { upper: -4, fore: 2 } },
      { pelvis: 12, chest: 20, leg: { thigh: 8, shank: -55 }, arm: { upper: -64, fore: 8 } },
      [HIGH, LOW],
    ),
  }),
  benchDip: (): ProfileMovement => ({
    muscles: ['triceps'],
    gear: { props: [{ under: 'hands', w: 150, h: 200 }] },
    anchor: 'hands',
    steps: two(
      {
        pelvis: -6,
        chest: -4,
        leg: { thigh: 64, shank: 62, foot: -50 },
        arm: { upper: -14, fore: -2 },
      },
      {
        pelvis: -6,
        chest: -4,
        leg: { thigh: 96, shank: 52, foot: -50 },
        arm: { upper: -74, fore: 4 },
      },
      [HIGH, LOW],
    ),
  }),

  // Épaules
  overheadPress: (gear: HeldGear): ProfileMovement => ({
    muscles: ['deltoids'],
    gear:
      gear === 'barbell'
        ? { barbell: true }
        : { ...held(gear === 'none' ? 'dumbbell' : gear), dumbbellAngle: 0 },
    steps: two(standing({ upper: 52, upperK: 0.8, fore: 170 }), standing(OVERHEAD)),
  }),
  seatedPress: (gear: HeldGear): ProfileMovement => ({
    muscles: ['deltoids'],
    gear: {
      ...(gear === 'barbell'
        ? { barbell: true }
        : { ...held(gear === 'none' ? 'dumbbell' : gear), dumbbellAngle: 0 }),
      bench: 'incline',
    },
    steps: two(
      { pelvis: -10, chest: -12, leg: SEATED, arm: { upper: 56, upperK: 0.8, fore: 172 } },
      { pelvis: -10, chest: -12, leg: SEATED, arm: { upper: 170, fore: 174 } },
    ),
  }),
  frontRaise: (gear: HeldGear): ProfileMovement => ({
    muscles: ['deltoids'],
    gear: gear === 'none' ? { plate: true } : heldOrCable(gear, [-190, 30]),
    steps: two(standing({ upper: 6, fore: 10 }), standing({ upper: 90, fore: 94 })),
  }),
  uprightRow: (gear: HeldGear): ProfileMovement => ({
    muscles: ['deltoids', 'traps'],
    gear: heldOrCable(gear === 'none' ? 'barbell' : gear, [120, 20]),
    // Coudes vers le spectateur : bras raccourcis par la perspective.
    steps: two(
      standing({ upper: 4, fore: 8 }),
      standing({ upper: 96, upperK: 0.45, fore: 6, foreK: 0.4 }, { shrug: 10 }),
    ),
  }),
  shrug: (gear: HeldGear): ProfileMovement => ({
    muscles: ['traps'],
    gear: held(gear === 'none' || gear === 'cable' ? 'dumbbell' : gear),
    steps: two(standing(HANG), standing(HANG, { shrug: 24 })),
  }),
  facePull: (): ProfileMovement => ({
    muscles: ['deltoids', 'traps'],
    gear: { cable: [440, 640] },
    steps: two(
      standing({ upper: 96, fore: 98 }, { pelvis: -4, chest: -6 }),
      standing({ upper: 104, upperK: 0.5, fore: 168, foreK: 0.75 }, { pelvis: -4, chest: -8 }),
      [START, END],
    ),
  }),

  // Dos
  pullUp: (): ProfileMovement => ({
    muscles: ['lats', 'biceps'],
    gear: { bar: true },
    anchor: 'hands',
    steps: two(
      { leg: { thigh: 6, shank: -28 }, arm: { upper: 178, fore: 180 } },
      { leg: { thigh: 6, shank: -28 }, arm: { upper: 34, fore: 176 } },
    ),
  }),
  deadHang: (): ProfileMovement => ({
    muscles: ['forearms', 'lats'],
    gear: { bar: true },
    anchor: 'hands',
    steps: [
      {
        label: 'Suspension',
        pose: { leg: { thigh: 4, shank: -6 }, arm: { upper: 178, fore: 180 } },
      },
    ],
  }),
  latPulldown: (): ProfileMovement => ({
    muscles: ['lats'],
    gear: { bench: 'seat', cable: [-190, 900], bar: true },
    steps: two(
      { chest: -4, leg: SEATED, arm: { upper: 172, fore: 176 } },
      { chest: -14, leg: SEATED, arm: { upper: 28, fore: 170 } },
      [START, END],
    ),
  }),
  straightArmPulldown: (): ProfileMovement => ({
    muscles: ['lats'],
    gear: { cable: [360, 800] },
    steps: two(
      standing({ upper: 118, fore: 122 }, { pelvis: 14, chest: 18 }),
      standing({ upper: 14, fore: 18 }, { pelvis: 14, chest: 18 }),
      [START, END],
    ),
  }),
  seatedRow: (): ProfileMovement => ({
    muscles: ['lats'],
    gear: { bench: 'seat', cable: [140, 420] },
    steps: two(
      {
        chest: 8,
        leg: { thigh: 80, shank: 30, foot: -50 },
        floor: 227,
        arm: { upper: 66, fore: 86 },
      },
      {
        chest: -8,
        leg: { thigh: 80, shank: 30, foot: -50 },
        floor: 227,
        arm: { upper: -38, fore: 82 },
      },
      [START, END],
    ),
  }),
  bentOverRow: (gear: HeldGear): ProfileMovement => ({
    muscles: ['lats'],
    gear: heldOrCable(gear === 'none' ? 'barbell' : gear, [300, 30]),
    steps: two(
      { ...BENT_OVER, arm: { upper: 2, fore: 2 } },
      { ...BENT_OVER, arm: { upper: -52, fore: 24 } },
      ['Bras tendus', 'Tirage'],
    ),
  }),
  pullover: (gear: HeldGear): ProfileMovement => ({
    muscles: ['lats', 'pecs'],
    gear: { ...held(gear === 'none' || gear === 'cable' ? 'dumbbell' : gear), bench: 'flat' },
    steps: two(
      { ...SUPINE, leg: ON_BENCH, arm: { upper: -112, fore: -104 } },
      { ...SUPINE, leg: ON_BENCH, arm: { upper: 178, fore: 180 } },
      ['Étirement', 'Retour'],
    ),
  }),
  superman: (): ProfileMovement => ({
    muscles: ['lowerBack', 'glutes'],
    anchor: 'hips',
    steps: two(
      {
        ...PRONE,
        head: -8,
        leg: { thigh: -90, shank: -90, foot: 172 },
        arm: { upper: 92, fore: 92, ...PALMS_DOWN },
      },
      {
        pelvis: 88,
        chest: 70,
        head: -22,
        leg: { thigh: -101, shank: -101, foot: 168 },
        arm: { upper: 104, fore: 106, grip: 'open' },
      },
      [START, END],
    ),
  }),

  // Pectoraux
  benchPress: (gear: HeldGear): ProfileMovement => ({
    muscles: ['pecs'],
    gear: {
      ...(gear === 'dumbbell' ? { dumbbell: true, dumbbellAngle: 0 } : { barbell: true }),
      bench: 'flat',
    },
    steps: two(
      { ...SUPINE, leg: ON_BENCH, arm: { upper: 178, fore: 180 } },
      { ...SUPINE, leg: ON_BENCH, arm: { upper: 62, upperK: 0.5, fore: 182, foreK: 0.9 } },
      [HIGH, LOW],
    ),
  }),
  inclinePress: (gear: HeldGear): ProfileMovement => ({
    muscles: ['pecs', 'deltoids'],
    gear: {
      ...(gear === 'barbell' ? { barbell: true } : { dumbbell: true, dumbbellAngle: 25 }),
      bench: 'incline',
    },
    steps: two(
      { pelvis: -52, chest: -55, leg: { thigh: 84, shank: -8 }, arm: { upper: 172, fore: 176 } },
      {
        pelvis: -52,
        chest: -55,
        leg: { thigh: 84, shank: -8 },
        arm: { upper: 50, upperK: 0.5, fore: 178, foreK: 0.9 },
      },
      [HIGH, LOW],
    ),
  }),
  declinePress: (gear: HeldGear): ProfileMovement => ({
    muscles: ['pecs'],
    gear: {
      ...(gear === 'dumbbell' ? { dumbbell: true, dumbbellAngle: 0 } : { barbell: true }),
      bench: 'flat',
    },
    steps: two(
      {
        pelvis: -104,
        chest: -104,
        leg: { thigh: 62, shank: -30, foot: 30 },
        arm: { upper: 180, fore: 182 },
      },
      {
        pelvis: -104,
        chest: -104,
        leg: { thigh: 62, shank: -30, foot: 30 },
        arm: { upper: 60, upperK: 0.5, fore: 184, foreK: 0.9 },
      },
      [HIGH, LOW],
    ),
  }),
  floorPress: (gear: HeldGear): ProfileMovement => ({
    muscles: ['pecs', 'triceps'],
    gear: gear === 'barbell' ? { barbell: true } : { dumbbell: true, dumbbellAngle: 0 },
    anchor: 'hips',
    steps: two(
      { ...SUPINE, leg: KNEES_UP, arm: { upper: 178, fore: 180 } },
      { ...SUPINE, leg: KNEES_UP, arm: { upper: 70, upperK: 0.45, fore: 182, foreK: 0.9 } },
      [HIGH, LOW],
    ),
  }),
  pushUp: (): ProfileMovement => ({
    muscles: ['pecs', 'triceps'],
    steps: two(
      { pelvis: 66, head: -18, leg: { thigh: -66, shank: -66, foot: 55 }, arm: floorHands() },
      { pelvis: 82, head: -22, leg: { thigh: -82, shank: -82, foot: 64 }, arm: floorHands() },
      [HIGH, LOW],
    ),
  }),
  inclinePushUp: (): ProfileMovement => ({
    muscles: ['pecs', 'triceps'],
    gear: { props: [{ under: 'hands', w: 150 }] },
    steps: two(
      { pelvis: 50, head: -14, leg: { thigh: -50, shank: -50, foot: 42 }, arm: floorHands(6, 166) },
      { pelvis: 66, head: -18, leg: { thigh: -66, shank: -66, foot: 55 }, arm: floorHands(6, 166) },
      [HIGH, LOW],
    ),
  }),
  declinePushUp: (): ProfileMovement => ({
    muscles: ['pecs', 'deltoids'],
    gear: { props: [{ under: 'feet', w: 150, dx: -20 }] },
    steps: two(
      {
        pelvis: 81,
        head: -18,
        lift: 150,
        leg: { thigh: -81, shank: -81, foot: 62 },
        arm: floorHands(),
      },
      {
        pelvis: 96,
        head: -24,
        lift: 150,
        leg: { thigh: -96, shank: -96, foot: 74 },
        arm: floorHands(),
      },
      [HIGH, LOW],
    ),
  }),
  kneePushUp: (): ProfileMovement => ({
    muscles: ['pecs', 'triceps'],
    anchor: 'knees',
    steps: two(
      { pelvis: 60, head: -16, leg: { thigh: -60, shank: -150, foot: 150 }, arm: floorHands() },
      { pelvis: 78, head: -20, leg: { thigh: -78, shank: -150, foot: 150 }, arm: floorHands() },
      [HIGH, LOW],
    ),
  }),

  // Jambes
  squat: (gear: HeldGear): ProfileMovement => {
    const arm: [FigureArmPose, FigureArmPose] =
      gear === 'barbell'
        ? [BAR_ON_TRAPS, BAR_ON_TRAPS]
        : gear === 'kettlebell'
          ? [GOBLET, GOBLET]
          : gear === 'dumbbell'
            ? [HANG, { upper: -8, fore: 4 }]
            : [HANG, { upper: 86, fore: 90, grip: 'open' }]
    return {
      muscles: ['quads', 'glutes'],
      gear: gear === 'kettlebell' ? { plate: true } : held(gear),
      steps: two(standing(arm[0]), { ...SQUAT_BOTTOM, arm: arm[1] }, [HIGH, LOW]),
    }
  },
  frontSquat: (): ProfileMovement => ({
    muscles: ['quads', 'glutes'],
    gear: { barbell: true },
    steps: two(
      standing(FRONT_RACK),
      { pelvis: 30, chest: 20, head: -14, leg: { thigh: 86, shank: -28 }, arm: FRONT_RACK },
      [HIGH, LOW],
    ),
  }),
  gobletSquat: (gear: HeldGear): ProfileMovement => ({
    muscles: ['quads', 'glutes'],
    gear: gear === 'dumbbell' ? { dumbbell: true, dumbbellAngle: 90 } : { plate: true },
    steps: two(
      standing(GOBLET),
      { pelvis: 32, chest: 22, head: -14, leg: { thigh: 86, shank: -28 }, arm: GOBLET },
      [HIGH, LOW],
    ),
  }),
  boxSquat: (gear: HeldGear): ProfileMovement => ({
    muscles: ['quads', 'glutes'],
    gear: {
      ...held(gear),
      props: [{ under: 'hips', w: 170, dx: -20 }],
    },
    steps: [
      {
        label: 'Assis sur la caisse',
        pose: {
          pelvis: 30,
          chest: 26,
          head: -18,
          leg: { thigh: 86, shank: -8 },
          arm:
            gear === 'dumbbell'
              ? HANG
              : gear === 'none'
                ? { upper: 86, fore: 90, grip: 'open' }
                : BAR_ON_TRAPS,
        },
      },
    ],
  }),
  wallSit: (): ProfileMovement => ({
    muscles: ['quads'],
    gear: { wall: true },
    steps: [
      {
        label: 'Maintien',
        pose: { leg: { thigh: 88, shank: -2 }, arm: { upper: 30, fore: 80, grip: 'open' } },
      },
    ],
  }),
  pistolSquat: (): ProfileMovement => ({
    muscles: ['quads', 'glutes'],
    steps: two(
      { leg: STAND, farLeg: { thigh: 34, shank: 26 }, arm: { upper: 70, fore: 80, grip: 'open' } },
      {
        pelvis: 40,
        chest: 36,
        head: -24,
        leg: { thigh: 96, shank: -36 },
        farLeg: { thigh: 92, shank: 90, foot: -70 },
        arm: { upper: 84, fore: 90, grip: 'open' },
      },
      [HIGH, LOW],
    ),
  }),
  lunge: (gear: HeldGear): ProfileMovement => ({
    muscles: ['quads', 'glutes'],
    gear: held(gear),
    steps: two(
      {
        leg: { thigh: 26, shank: -6 },
        farLeg: { thigh: -30, shank: -46, foot: 40 },
        arm: gear === 'barbell' ? BAR_ON_TRAPS : HANG,
      },
      {
        pelvis: 4,
        leg: { thigh: 84, shank: -4 },
        farLeg: { thigh: -8, shank: -98, foot: 68 },
        arm: gear === 'barbell' ? BAR_ON_TRAPS : HANG,
      },
      [HIGH, LOW],
    ),
  }),
  bulgarianSplitSquat: (gear: HeldGear): ProfileMovement => ({
    muscles: ['quads', 'glutes'],
    gear: { ...held(gear), props: [{ under: 'farFoot', w: 150, dx: -30 }] },
    steps: two(
      {
        pelvis: 6,
        leg: { thigh: 30, shank: -6 },
        farLeg: { thigh: -26, shank: -78, foot: 100 },
        arm: gear === 'barbell' ? BAR_ON_TRAPS : HANG,
      },
      {
        pelvis: 14,
        chest: 14,
        leg: { thigh: 82, shank: -10 },
        farLeg: { thigh: -6, shank: -112, foot: 110 },
        arm: gear === 'barbell' ? BAR_ON_TRAPS : HANG,
      },
      [HIGH, LOW],
    ),
  }),
  stepUp: (gear: HeldGear): ProfileMovement => ({
    muscles: ['quads', 'glutes'],
    gear: { ...held(gear), props: [{ under: 'feet', w: 190, h: 150 }] },
    steps: two(
      {
        pelvis: 10,
        chest: 12,
        lift: 150,
        leg: { thigh: 76, shank: -12 },
        farLeg: { thigh: -4, shank: -4 },
        arm: HANG,
      },
      { lift: 150, leg: STAND, farLeg: { thigh: 26, shank: -40 }, arm: HANG },
      [START, 'Montée'],
    ),
  }),
  deadlift: (gear: HeldGear): ProfileMovement => ({
    muscles: ['hamstrings', 'glutes', 'lowerBack'],
    gear: held(gear === 'none' || gear === 'cable' ? 'barbell' : gear),
    steps: two({ ...DEADLIFT_START, arm: { upper: 0, fore: 2 } }, standing({ upper: 4, fore: 6 }), [
      START,
      'Verrouillage',
    ]),
  }),
  romanianDeadlift: (gear: HeldGear): ProfileMovement => ({
    muscles: ['hamstrings', 'glutes'],
    gear: held(gear === 'none' || gear === 'cable' ? 'barbell' : gear),
    steps: two(standing({ upper: 4, fore: 6 }), { ...HINGE, arm: { upper: 2, fore: 2 } }, [
      HIGH,
      LOW,
    ]),
  }),
  singleLegDeadlift: (gear: HeldGear): ProfileMovement => ({
    muscles: ['hamstrings', 'glutes'],
    gear: held(gear === 'none' || gear === 'cable' ? 'dumbbell' : gear),
    steps: two(
      standing({ upper: 4, fore: 6 }),
      {
        pelvis: 74,
        chest: 78,
        head: -34,
        leg: { thigh: 8, shank: -4 },
        farLeg: { thigh: -76, shank: -80, foot: 60 },
        arm: { upper: 2, fore: 2 },
      },
      [HIGH, LOW],
    ),
  }),
  goodMorning: (): ProfileMovement => ({
    muscles: ['hamstrings', 'lowerBack'],
    gear: { barbell: true },
    steps: two(standing(BAR_ON_TRAPS), { ...HINGE, arm: BAR_ON_TRAPS }, [HIGH, LOW]),
  }),
  hipThrust: (gear: HeldGear): ProfileMovement => ({
    muscles: ['glutes'],
    gear: {
      ...held(gear === 'none' ? 'barbell' : gear),
      props: [{ under: 'shoulders', w: 120, dx: -40 }],
    },
    steps: two(
      {
        pelvis: -52,
        chest: -48,
        head: 14,
        leg: { thigh: 132, shank: 14 },
        arm: { reach: { at: [40, -36], frame: 'pelvis', bend: 1 } },
      },
      {
        pelvis: -92,
        chest: -84,
        head: 22,
        leg: { thigh: 90, shank: 0 },
        arm: { reach: { at: [40, -36], frame: 'pelvis', bend: 1 } },
      },
    ),
  }),
  gluteBridge: (): ProfileMovement => ({
    muscles: ['glutes'],
    steps: two(
      { ...SUPINE, leg: KNEES_UP, arm: { upper: 88, fore: 90, ...PALMS_DOWN } },
      {
        pelvis: -112,
        chest: -110,
        head: 14,
        leg: { thigh: 112, shank: 0 },
        arm: { upper: 70, fore: 74, ...PALMS_DOWN, hand: 90 },
      },
    ),
  }),
  gluteKickback: (): ProfileMovement => ({
    muscles: ['glutes'],
    anchor: 'hips',
    steps: two(
      {
        pelvis: 22,
        chest: 26,
        head: -12,
        leg: { thigh: 6, shank: -8 },
        farLeg: { thigh: 6, shank: -8 },
        arm: { upper: 74, fore: 84 },
      },
      {
        pelvis: 22,
        chest: 26,
        head: -12,
        leg: { thigh: -42, shank: -56, foot: 40 },
        farLeg: { thigh: 6, shank: -8 },
        arm: { upper: 74, fore: 84 },
      },
      [START, END],
    ),
  }),
  donkeyKick: (): ProfileMovement => ({
    muscles: ['glutes'],
    anchor: 'hips',
    steps: two(
      { ...ALL_FOURS, leg: KNEELING, arm: floorHands(0) },
      {
        ...ALL_FOURS,
        leg: { thigh: -78, shank: -168, foot: 150 },
        farLeg: KNEELING,
        arm: floorHands(0),
      },
      [START, END],
    ),
  }),
  calfRaise: (gear: HeldGear): ProfileMovement => ({
    muscles: ['calves'],
    gear: held(gear === 'cable' ? 'none' : gear),
    steps: two(standing(gear === 'barbell' ? BAR_ON_TRAPS : HANG), {
      leg: { thigh: 2, shank: -3, foot: 26 },
      arm: gear === 'barbell' ? BAR_ON_TRAPS : HANG,
    }),
  }),
  seatedCalfRaise: (): ProfileMovement => ({
    muscles: ['calves'],
    gear: { bench: 'seat' },
    steps: two(
      {
        leg: SEATED,
        floor: 227,
        arm: { reach: { at: [150, 60], frame: 'pelvis', bend: -1 }, grip: 'open' },
      },
      {
        leg: { thigh: 96, shank: -4, foot: 28 },
        floor: 227,
        arm: { reach: { at: [150, 40], frame: 'pelvis', bend: -1 }, grip: 'open' },
      },
    ),
  }),
  legExtension: (): ProfileMovement => ({
    muscles: ['quads'],
    gear: { bench: 'incline' },
    anchor: 'hips',
    steps: two(
      {
        pelvis: -12,
        chest: -14,
        floor: 227,
        leg: { thigh: 88, shank: -6 },
        arm: { upper: 10, fore: 60 },
      },
      {
        pelvis: -12,
        chest: -14,
        floor: 227,
        leg: { thigh: 88, shank: 80, foot: -76 },
        arm: { upper: 10, fore: 60 },
      },
      [START, 'Extension'],
    ),
  }),
  seatedLegCurl: (): ProfileMovement => ({
    muscles: ['hamstrings'],
    gear: { bench: 'incline' },
    anchor: 'hips',
    steps: two(
      {
        pelvis: -12,
        chest: -14,
        floor: 227,
        leg: { thigh: 88, shank: 72, foot: -70 },
        arm: { upper: 10, fore: 60 },
      },
      {
        pelvis: -12,
        chest: -14,
        floor: 227,
        leg: { thigh: 88, shank: -34, foot: 30 },
        arm: { upper: 10, fore: 60 },
      },
      [START, 'Flexion'],
    ),
  }),
  lyingLegCurl: (): ProfileMovement => ({
    muscles: ['hamstrings'],
    gear: { bench: 'prone' },
    anchor: 'hips',
    steps: two(
      {
        ...PRONE,
        head: -16,
        floor: 250,
        leg: { thigh: -90, shank: -92, foot: 150 },
        arm: { upper: 40, fore: 110 },
      },
      {
        ...PRONE,
        head: -16,
        floor: 250,
        leg: { thigh: -90, shank: -172, foot: 200 },
        arm: { upper: 40, fore: 110 },
      },
      [START, 'Flexion'],
    ),
  }),
  legPress: (): ProfileMovement => ({
    muscles: ['quads', 'glutes'],
    gear: { bench: 'incline', footplate: true },
    anchor: 'hips',
    steps: two(
      {
        pelvis: -50,
        chest: -52,
        floor: 240,
        leg: { thigh: 164, shank: 84, foot: -125 },
        arm: { upper: 20, fore: 50 },
      },
      {
        pelvis: -50,
        chest: -52,
        floor: 240,
        leg: { thigh: 128, shank: 122, foot: -125 },
        arm: { upper: 20, fore: 50 },
      },
      ['Jambes fléchies', 'Poussée'],
    ),
  }),
  nordicCurl: (): ProfileMovement => ({
    muscles: ['hamstrings'],
    anchor: 'knees',
    steps: two(
      { leg: KNEELING, arm: { upper: 30, fore: 130, grip: 'open' } },
      {
        pelvis: 52,
        chest: 52,
        head: -20,
        leg: { thigh: -52, shank: -90, foot: 180 },
        arm: { upper: 80, fore: 150, grip: 'open' },
      },
      [HIGH, 'Descente'],
    ),
  }),

  // Gainage et abdominaux
  plank: (): ProfileMovement => ({
    muscles: ['abs'],
    steps: [
      {
        label: 'Maintien',
        pose: {
          pelvis: 78,
          head: -16,
          leg: { thigh: -78, shank: -78, foot: 62 },
          arm: { upper: 4, fore: 90, ...PALMS_DOWN },
        },
      },
    ],
  }),
  highPlank: (): ProfileMovement => ({
    muscles: ['abs'],
    steps: [
      {
        label: 'Maintien',
        pose: {
          pelvis: 66,
          head: -18,
          leg: { thigh: -66, shank: -66, foot: 55 },
          arm: floorHands(),
        },
      },
    ],
  }),
  mountainClimber: (): ProfileMovement => ({
    muscles: ['abs'],
    anchor: 'hips',
    steps: two(
      {
        pelvis: 66,
        head: -18,
        leg: { thigh: 62, shank: -72, foot: 50 },
        farLeg: { thigh: -66, shank: -66, foot: 55 },
        arm: floorHands(),
      },
      {
        pelvis: 66,
        head: -18,
        leg: { thigh: -66, shank: -66, foot: 55 },
        farLeg: { thigh: 62, shank: -72, foot: 50 },
        arm: floorHands(),
      },
      ['Genou droit', 'Genou gauche'],
    ),
  }),
  crunch: (): ProfileMovement => ({
    muscles: ['abs'],
    anchor: 'hips',
    steps: two(
      { ...SUPINE, head: 6, leg: KNEES_UP, arm: armsCrossed(-90) },
      { pelvis: -90, chest: -62, head: 18, leg: KNEES_UP, arm: armsCrossed(-62) },
      [START, END],
    ),
  }),
  sitUp: (): ProfileMovement => ({
    muscles: ['abs'],
    anchor: 'hips',
    steps: two(
      { ...SUPINE, head: 6, leg: KNEES_UP, arm: armsCrossed(-90) },
      { pelvis: -30, chest: -16, head: 6, leg: KNEES_UP, arm: armsCrossed(-16) },
      [LOW, HIGH],
    ),
  }),
  lyingLegRaise: (): ProfileMovement => ({
    muscles: ['abs'],
    anchor: 'hips',
    steps: two(
      {
        ...SUPINE,
        leg: { thigh: 94, shank: 94, foot: -80 },
        arm: { upper: 86, fore: 90, ...PALMS_DOWN },
      },
      {
        ...SUPINE,
        leg: { thigh: 176, shank: 176, foot: -170 },
        arm: { upper: 86, fore: 90, ...PALMS_DOWN },
      },
    ),
  }),
  flutterKicks: (): ProfileMovement => ({
    muscles: ['abs'],
    anchor: 'hips',
    steps: two(
      {
        ...SUPINE,
        head: 12,
        leg: { thigh: 100, shank: 100, foot: -90 },
        farLeg: { thigh: 124, shank: 124, foot: -110 },
        arm: { upper: 86, fore: 90, ...PALMS_DOWN },
      },
      {
        ...SUPINE,
        head: 12,
        leg: { thigh: 124, shank: 124, foot: -110 },
        farLeg: { thigh: 100, shank: 100, foot: -90 },
        arm: { upper: 86, fore: 90, ...PALMS_DOWN },
      },
      ['Jambe droite', 'Jambe gauche'],
    ),
  }),
  hangingLegRaise: (): ProfileMovement => ({
    muscles: ['abs'],
    gear: { bar: true },
    anchor: 'hands',
    steps: two(
      { leg: { thigh: 4, shank: -4 }, arm: { upper: 178, fore: 180 } },
      { leg: { thigh: 92, shank: 90, foot: -80 }, arm: { upper: 178, fore: 180 } },
    ),
  }),
  hangingKneeRaise: (): ProfileMovement => ({
    muscles: ['abs'],
    gear: { bar: true },
    anchor: 'hands',
    steps: two(
      { leg: { thigh: 4, shank: -4 }, arm: { upper: 178, fore: 180 } },
      { leg: { thigh: 104, shank: -14 }, arm: { upper: 178, fore: 180 } },
    ),
  }),
  hollowHold: (): ProfileMovement => ({
    muscles: ['abs'],
    anchor: 'hips',
    steps: [
      {
        label: 'Maintien',
        pose: {
          pelvis: -92,
          chest: -76,
          head: 14,
          leg: { thigh: 108, shank: 108, foot: -100 },
          arm: { upper: -112, fore: -108, grip: 'open' },
        },
      },
    ],
  }),
  vSit: (gear: HeldGear): ProfileMovement => ({
    muscles: ['abs'],
    gear: gear === 'none' ? {} : { plate: true },
    anchor: 'hips',
    steps: [
      {
        label: 'Maintien',
        pose: {
          pelvis: -42,
          chest: -30,
          head: 8,
          leg: { thigh: 122, shank: 62, foot: -40 },
          arm: { reach: { at: [96, -96], frame: 'chest', bend: -1 } },
        },
      },
    ],
  }),
  abWheel: (): ProfileMovement => ({
    muscles: ['abs'],
    gear: { wheel: true },
    anchor: 'knees',
    steps: two(
      {
        pelvis: 52,
        chest: 58,
        head: -22,
        leg: { thigh: 14, shank: -90, foot: 180 },
        arm: { reach: { at: [30, 40], frame: 'floor', bend: -1 } },
      },
      {
        pelvis: 76,
        chest: 80,
        head: -26,
        leg: { thigh: -44, shank: -90, foot: 180 },
        arm: { reach: { at: [250, 40], frame: 'floor', bend: -1 } },
      },
      [START, 'Extension'],
    ),
  }),
  birdDog: (): ProfileMovement => ({
    muscles: ['lowerBack', 'glutes'],
    anchor: 'hips',
    steps: two(
      { ...ALL_FOURS, leg: KNEELING, arm: floorHands(0) },
      {
        ...ALL_FOURS,
        leg: KNEELING,
        farLeg: { thigh: -88, shank: -88, foot: 150 },
        arm: { upper: 96, fore: 98, grip: 'open' },
        farArm: floorHands(0),
      },
      [START, 'Extension'],
    ),
  }),

  // Mouvements complets et cardio
  kettlebellSwing: (): ProfileMovement => ({
    muscles: ['glutes', 'hamstrings'],
    gear: { kettlebell: true },
    steps: two(
      {
        pelvis: 56,
        chest: 60,
        head: -30,
        leg: { thigh: 30, shank: -14 },
        arm: { upper: -22, fore: -16 },
      },
      standing({ upper: 88, fore: 90 }),
      [LOW, HIGH],
    ),
  }),
  clean: (gear: HeldGear): ProfileMovement => ({
    muscles: ['quads', 'glutes', 'traps'],
    gear: held(gear === 'none' || gear === 'cable' ? 'barbell' : gear),
    steps: two({ ...DEADLIFT_START, arm: { upper: 0, fore: 2 } }, standing(FRONT_RACK), [
      START,
      'Réception',
    ]),
  }),
  snatch: (gear: HeldGear): ProfileMovement => ({
    muscles: ['quads', 'glutes', 'deltoids'],
    gear: held(gear === 'none' || gear === 'cable' ? 'barbell' : gear),
    steps: two({ ...DEADLIFT_START, arm: { upper: 0, fore: 2 } }, standing(OVERHEAD), [
      START,
      'Réception',
    ]),
  }),
  thruster: (gear: HeldGear): ProfileMovement => ({
    muscles: ['quads', 'deltoids'],
    gear: held(gear === 'none' || gear === 'cable' ? 'barbell' : gear),
    steps: two(
      { pelvis: 30, chest: 20, head: -14, leg: { thigh: 86, shank: -28 }, arm: FRONT_RACK },
      standing(OVERHEAD),
      [LOW, HIGH],
    ),
  }),
  carry: (gear: HeldGear): ProfileMovement => ({
    muscles: ['forearms', 'traps'],
    gear: held(gear === 'none' || gear === 'cable' || gear === 'barbell' ? 'dumbbell' : gear),
    steps: two(
      { leg: { thigh: 22, shank: -4 }, farLeg: { thigh: -18, shank: -36, foot: 26 }, arm: HANG },
      { leg: { thigh: -18, shank: -36, foot: 26 }, farLeg: { thigh: 22, shank: -4 }, arm: HANG },
      ['Pas droit', 'Pas gauche'],
    ),
  }),
  run: (): ProfileMovement => ({
    muscles: ['quads', 'calves'],
    anchor: 'hips',
    steps: two(
      {
        pelvis: 8,
        chest: 12,
        leg: { thigh: 54, shank: -42 },
        farLeg: { thigh: -30, shank: -96, foot: 44 },
        arm: { upper: -34, fore: 56 },
        farArm: { upper: 38, fore: 122 },
      },
      {
        pelvis: 8,
        chest: 12,
        leg: { thigh: -30, shank: -96, foot: 44 },
        farLeg: { thigh: 54, shank: -42 },
        arm: { upper: 38, fore: 122 },
        farArm: { upper: -34, fore: 56 },
      },
      ['Foulée droite', 'Foulée gauche'],
    ),
  }),
  walk: (): ProfileMovement => ({
    muscles: ['quads', 'calves'],
    anchor: 'hips',
    steps: two(
      {
        leg: { thigh: 24, shank: -2 },
        farLeg: { thigh: -20, shank: -40, foot: 28 },
        arm: { upper: -22, fore: -6, grip: 'open' },
        farArm: { upper: 24, fore: 44, grip: 'open' },
      },
      {
        leg: { thigh: -20, shank: -40, foot: 28 },
        farLeg: { thigh: 24, shank: -2 },
        arm: { upper: 24, fore: 44, grip: 'open' },
        farArm: { upper: -22, fore: -6, grip: 'open' },
      },
      ['Pas droit', 'Pas gauche'],
    ),
  }),
  highKnees: (): ProfileMovement => ({
    muscles: ['quads', 'abs'],
    anchor: 'hips',
    steps: two(
      {
        leg: { thigh: 94, shank: -6 },
        farLeg: STAND,
        arm: { upper: -30, fore: 60 },
        farArm: { upper: 40, fore: 124 },
      },
      {
        leg: STAND,
        farLeg: { thigh: 94, shank: -6 },
        arm: { upper: 40, fore: 124 },
        farArm: { upper: -30, fore: 60 },
      },
      ['Genou droit', 'Genou gauche'],
    ),
  }),
  squatJump: (): ProfileMovement => ({
    muscles: ['quads', 'glutes', 'calves'],
    steps: two(
      { ...SQUAT_BOTTOM, arm: { upper: -40, fore: -20, grip: 'open' } },
      { leg: { thigh: 2, shank: -3, foot: 34 }, arm: { upper: 168, fore: 174, grip: 'open' } },
      ['Impulsion', 'Saut'],
    ),
  }),
  burpee: (): ProfileMovement => ({
    muscles: ['pecs', 'quads'],
    steps: two(
      { pelvis: 82, head: -22, leg: { thigh: -82, shank: -82, foot: 64 }, arm: floorHands() },
      { leg: { thigh: 2, shank: -3, foot: 34 }, arm: { upper: 168, fore: 174, grip: 'open' } },
      ['Pompe', 'Saut'],
    ),
  }),
} satisfies Record<string, (gear: HeldGear) => ProfileMovement>

export const MOVEMENTS = { ...PROFILE_MOVEMENTS, ...FRONT_MOVEMENTS, ...EXTRA_PROFILE_MOVEMENTS } satisfies Record<
  string,
  (gear: HeldGear) => Movement
>

export type MovementId = keyof typeof MOVEMENTS

/** Rend un mouvement avec le modèle qui convient (profil ou face). */
export function renderMovement(id: string, movement: Movement): RenderedFigureStep[] {
  return 'view' in movement
    ? renderFrontExercise({ id, ...movement })
    : renderFigureExercise({ id, ...movement })
}
