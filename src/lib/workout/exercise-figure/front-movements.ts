import type { FrontArmPose, FrontExercise, FrontLegPose, FrontPose } from './front'

/** Mouvements vus de face : plan frontal, illisibles de profil. */
export type FrontMovement = Omit<FrontExercise, 'id'> & { view: 'front' }
/** Charge tenue (même liste que le modèle de profil). */
export type FrontHeldGear = 'dumbbell' | 'barbell' | 'kettlebell' | 'cable' | 'none'

const STAND: FrontLegPose = { thigh: 4 }
const HANG: FrontArmPose = { upper: 10, fore: 5 }
/** Bras écartés du corps : dégage les hanches. */
const LOOSE: FrontArmPose = { upper: 24, fore: 6 }
const ON_HIPS: FrontArmPose = { upper: 38, fore: -42 }
/** Assis face au spectateur : cuisses en raccourci. */
const SEATED: FrontLegPose = { thigh: 6, thighK: 0.42, shank: 0 }
const ARMS_OUT: FrontArmPose = { upper: 86, fore: 90 }

const two = (
  a: FrontPose,
  b: FrontPose,
  labels: [string, string] = ['Position basse', 'Position haute'],
) => [
  { label: labels[0], pose: a },
  { label: labels[1], pose: b },
]
const standing = (arm: FrontArmPose, extra: Partial<FrontPose> = {}): FrontPose => ({
  leg: STAND,
  arm,
  ...extra,
})

export const FRONT_MOVEMENTS = {
  lateralRaise: (gear: FrontHeldGear): FrontMovement => ({
    view: 'front',
    muscles: ['deltoids'],
    gear:
      gear === 'cable'
        ? {
            cables: [
              [-250, 30],
              [250, 30],
            ],
          }
        : { dumbbell: 'end' },
    steps: two(standing(HANG), standing(ARMS_OUT)),
  }),
  yRaise: (gear: FrontHeldGear): FrontMovement => ({
    view: 'front',
    muscles: ['deltoids', 'traps'],
    gear: gear === 'dumbbell' ? { dumbbell: 'end' } : {},
    steps: two(standing({ upper: 10, fore: 6 }), standing({ upper: 138, fore: 142 })),
  }),
  cableFly: (): FrontMovement => ({
    view: 'front',
    muscles: ['pecs'],
    gear: {
      cables: [
        [330, 700],
        [-330, 700],
      ],
    },
    steps: two(
      standing({ upper: 84, fore: 104 }),
      standing({ upper: 30, upperK: 0.8, fore: -70, foreK: 0.8 }),
      ['Ouverture', 'Contraction'],
    ),
  }),
  lyingFly: (): FrontMovement => ({
    view: 'front',
    muscles: ['pecs'],
    gear: { dumbbell: 'side', bench: true },
    steps: two(
      { leg: { thigh: 8 }, arm: { upper: 84, fore: 98 } },
      { leg: { thigh: 8 }, arm: { upper: 70, upperK: 0.3, fore: -40, foreK: 0.3, hand: 100 } },
      ['Ouverture', 'Contraction'],
    ),
  }),
  pecDeck: (): FrontMovement => ({
    view: 'front',
    muscles: ['pecs'],
    gear: { seat: true },
    anchor: 'hips',
    steps: two(
      { leg: SEATED, arm: ARMS_OUT },
      { leg: SEATED, arm: { upper: 80, upperK: 0.45, fore: 60, foreK: 0.4 } },
      ['Ouverture', 'Contraction'],
    ),
  }),
  reverseFly: (gear: FrontHeldGear): FrontMovement => ({
    view: 'front',
    muscles: ['deltoids', 'traps'],
    gear: gear === 'dumbbell' ? { dumbbell: 'end' } : gear === 'cable' ? { band: true } : {},
    steps: two(standing({ upper: 80, upperK: 0.4, fore: 60, foreK: 0.4 }), standing(ARMS_OUT), [
      'Départ',
      'Ouverture',
    ]),
  }),
  standingAbduction: (): FrontMovement => ({
    view: 'front',
    muscles: ['abductors'],
    anchor: 'leftFoot',
    steps: two(standing(LOOSE), { leg: { thigh: 38 }, leftLeg: STAND, arm: LOOSE }, [
      'Départ',
      'Écartement',
    ]),
  }),
  standingAdduction: (): FrontMovement => ({
    view: 'front',
    muscles: ['adductors'],
    anchor: 'leftFoot',
    steps: two(
      { leg: { thigh: 32 }, leftLeg: STAND, arm: ON_HIPS },
      { leg: { thigh: -4, shank: -8 }, leftLeg: STAND, arm: ON_HIPS },
      ['Départ', 'Resserrement'],
    ),
  }),
  seatedAbduction: (): FrontMovement => ({
    view: 'front',
    muscles: ['abductors'],
    gear: { seat: true },
    anchor: 'hips',
    steps: two(
      { leg: SEATED, arm: { upper: 12, fore: -6 } },
      { leg: { thigh: 52, thighK: 0.55, shank: 0 }, arm: { upper: 12, fore: -6 } },
      ['Départ', 'Écartement'],
    ),
  }),
  seatedAdduction: (): FrontMovement => ({
    view: 'front',
    muscles: ['adductors'],
    gear: { seat: true },
    anchor: 'hips',
    steps: two(
      { leg: { thigh: 52, thighK: 0.55, shank: 0 }, arm: { upper: 12, fore: -6 } },
      { leg: SEATED, arm: { upper: 12, fore: -6 } },
      ['Départ', 'Resserrement'],
    ),
  }),
  sideLyingAbduction: (): FrontMovement => ({
    view: 'front',
    muscles: ['abductors'],
    anchor: 'hips',
    steps: two(
      {
        roll: -90,
        leg: { thigh: 0 },
        arm: ON_HIPS,
        leftArm: { upper: 172, fore: 176 },
      },
      {
        roll: -90,
        leg: { thigh: 34 },
        leftLeg: { thigh: 0 },
        arm: ON_HIPS,
        leftArm: { upper: 172, fore: 176 },
      },
      ['Départ', 'Élévation'],
    ),
  }),
  sideBend: (gear: FrontHeldGear): FrontMovement => ({
    view: 'front',
    muscles: ['obliques'],
    gear: gear === 'none' ? {} : { dumbbell: 'end' },
    steps: two(
      standing(HANG),
      standing({ upper: 2, fore: 0 }, { chest: 18, head: 8, leftArm: { upper: 19, fore: 12 } }),
      ['Départ', 'Inclinaison'],
    ),
  }),
  sidePlank: (): FrontMovement => ({
    view: 'front',
    muscles: ['obliques'],
    anchor: 'hips',
    steps: [
      {
        label: 'Maintien',
        pose: {
          roll: -67,
          leg: { thigh: 0 },
          arm: ON_HIPS,
          leftArm: { upper: 67, fore: 67, foreK: 0.3, hand: 157 },
        },
      },
    ],
  }),
  jumpingJack: (): FrontMovement => ({
    view: 'front',
    muscles: ['deltoids', 'calves'],
    steps: two(standing({ ...HANG }), { leg: { thigh: 20 }, arm: { upper: 150, fore: 164 } }, [
      'Départ',
      'Écart',
    ]),
  }),
  lateralLunge: (): FrontMovement => ({
    view: 'front',
    muscles: ['quads', 'adductors'],
    steps: two(
      standing({ upper: 22, fore: -60 }),
      {
        leg: { thigh: 58, shank: -12, foot: 8 },
        leftLeg: { thigh: 40, shank: 40, foot: 4 },
        arm: { upper: 22, fore: -60 },
      },
      ['Position haute', 'Position basse'],
    ),
  }),
} satisfies Record<string, (gear: FrontHeldGear) => FrontMovement>
