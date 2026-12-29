/** Ce qui change d'un sport de distance à l'autre : unités, longueurs de tour, raccourcis. */
type Target = { start: number; min: number; max: number; step: number }

export type WorkStep = { seconds: number } | { meters: number }
export type Preset = { label: string; reps: number; work: WorkStep; rest: number }

export type DistanceProfile = {
  unit: 'km' | 'm'
  /** Allure en temps pour `per` mètres, ou vitesse en km/h. */
  rate: 'pace' | 'speed'
  per: 1_000 | 500 | 100
  /** Longueurs de tour proposées (m), la première par défaut. */
  laps: readonly number[]
  /** Pas du réglage d'une distance (m). */
  workStep: number
  goalStep: number
  goalStart: number
  climb: boolean
  target: Target
  presets: readonly Preset[]
  /** Distances des meilleurs temps (m). */
  efforts: readonly number[]
}

const TIMED: readonly Preset[] = [
  { label: 'Court', reps: 10, work: { seconds: 30 }, rest: 30 },
  { label: 'Moyen', reps: 6, work: { seconds: 120 }, rest: 90 },
  { label: 'Long', reps: 4, work: { seconds: 300 }, rest: 120 },
]

const RUN: DistanceProfile = {
  unit: 'km',
  rate: 'pace',
  per: 1_000,
  laps: [1_000, 400],
  workStep: 100,
  goalStep: 500,
  goalStart: 5_000,
  climb: false,
  target: { start: 330, min: 150, max: 900, step: 5 },
  presets: [
    { label: 'Court', reps: 10, work: { seconds: 30 }, rest: 30 },
    { label: 'Moyen', reps: 6, work: { meters: 400 }, rest: 90 },
    { label: 'Long', reps: 4, work: { meters: 1_000 }, rest: 120 },
  ],
  efforts: [1_000, 5_000, 10_000],
}

const SPEED: DistanceProfile = {
  ...RUN,
  rate: 'speed',
  laps: [1_000, 5_000],
  workStep: 500,
  goalStep: 1_000,
  goalStart: 10_000,
  target: { start: 15, min: 2, max: 60, step: 0.5 },
  presets: TIMED,
  efforts: [],
}

const PROFILES: Record<string, DistanceProfile> = {
  running: RUN,
  trail: { ...RUN, climb: true },
  walking: { ...RUN, laps: [1_000], target: { ...RUN.target, start: 660, max: 1_500 }, presets: TIMED },
  treadmill: {
    ...RUN,
    rate: 'speed',
    laps: [1_000],
    target: { start: 10, min: 2, max: 25, step: 0.5 },
  },
  hiking: { ...SPEED, climb: true, target: { ...SPEED.target, start: 4 } },
  cycling: { ...SPEED, climb: true, goalStart: 20_000, target: { ...SPEED.target, start: 22 } },
  swimming: {
    ...RUN,
    unit: 'm',
    per: 100,
    laps: [50, 25, 100],
    workStep: 25,
    goalStep: 100,
    goalStart: 1_000,
    target: { start: 135, min: 45, max: 360, step: 5 },
    presets: [
      { label: 'Court', reps: 10, work: { meters: 50 }, rest: 20 },
      { label: 'Moyen', reps: 8, work: { meters: 100 }, rest: 30 },
      { label: 'Long', reps: 4, work: { meters: 200 }, rest: 45 },
    ],
    efforts: [100, 400, 1_000],
  },
  rowing: {
    ...RUN,
    unit: 'm',
    per: 500,
    laps: [500, 1_000],
    goalStart: 2_000,
    target: { start: 135, min: 75, max: 300, step: 1 },
    presets: [
      { label: 'Court', reps: 8, work: { seconds: 30 }, rest: 30 },
      { label: 'Moyen', reps: 5, work: { meters: 500 }, rest: 120 },
      { label: 'Long', reps: 3, work: { meters: 1_000 }, rest: 180 },
    ],
    efforts: [500, 2_000, 5_000],
  },
}

export function distanceProfile(sportKey: string): DistanceProfile {
  return Object.hasOwn(PROFILES, sportKey) ? PROFILES[sportKey]! : SPEED
}
