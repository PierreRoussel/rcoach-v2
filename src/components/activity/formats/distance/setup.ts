import { distanceProfile, type Preset } from '@/components/activity/formats/distance/profile'
import { isGpsSport } from '@/lib/activity/gps/sports'
import type { ActivitySetup } from '@/lib/activity/types'

export type DistanceSetup = {
  /** Distance mesurée par GPS (Android) ; sinon, les tours marqués à la main. */
  gps: boolean
  mode: 'free' | 'goal' | 'intervals'
  /** Longueur d'un tour (m) ; 0 : inconnue. */
  lapM: number
  goalKind: 'distance' | 'duration'
  goalM: number
  goalS: number
  /** Allure (s) ou vitesse (km/h) visée ; 0 : aucune. */
  target: number
  warm: number
  reps: number
  workKind: 'time' | 'distance'
  workS: number
  workM: number
  rest: number
  cool: number
}

export const LIMITS = {
  goalM: [100, 500_000],
  goalS: [300, 43_200],
  warm: [0, 3_600],
  reps: [1, 30],
  workS: [10, 3_600],
  workM: [25, 20_000],
  rest: [0, 900],
  cool: [0, 3_600],
} as const

export function presetSetup({ reps, work, rest }: Preset): Partial<DistanceSetup> {
  return 'meters' in work
    ? { reps, rest, workKind: 'distance', workM: work.meters }
    : { reps, rest, workKind: 'time', workS: work.seconds }
}

export function defaultDistanceSetup(sportKey: string): DistanceSetup {
  const profile = distanceProfile(sportKey)
  return {
    gps: false,
    mode: 'free',
    lapM: profile.laps[0]!,
    goalKind: 'distance',
    goalM: profile.goalStart,
    goalS: 1_800,
    target: 0,
    warm: 600,
    reps: 6,
    workKind: 'time',
    workS: 60,
    workM: profile.workStep * 4,
    rest: 60,
    cool: 300,
    ...presetSetup(profile.presets[1]!),
  }
}

/** Réglage relu de l'appareil, peut-être écrit par une autre version : tout est vérifié et borné. */
export function readSetup(raw: ActivitySetup | undefined, sportKey: string): DistanceSetup {
  const profile = distanceProfile(sportKey)
  const base = defaultDistanceSetup(sportKey)
  // Séance commencée sans écran « Préparer » : la longueur du tour n'a jamais été demandée.
  if (!raw) return { ...base, lapM: 0 }
  const pick = <T extends string>(key: keyof DistanceSetup, values: readonly T[]) =>
    values.includes(raw[key] as T) ? (raw[key] as T) : (base[key] as T)
  const clamp = (key: keyof typeof LIMITS) => {
    const value = raw[key]
    const [min, max] = LIMITS[key]
    return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : base[key]
  }
  const target = raw.target
  return {
    gps: raw.gps === true && isGpsSport(sportKey),
    mode: pick('mode', ['free', 'goal', 'intervals']),
    lapM: raw.lapM === 0 || profile.laps.includes(raw.lapM as number) ? (raw.lapM as number) : base.lapM,
    goalKind: pick('goalKind', ['distance', 'duration']),
    goalM: clamp('goalM'),
    goalS: clamp('goalS'),
    target:
      typeof target === 'number' && target >= profile.target.min && target <= profile.target.max ? target : 0,
    warm: clamp('warm'),
    reps: clamp('reps'),
    workKind: pick('workKind', ['time', 'distance']),
    workS: clamp('workS'),
    workM: clamp('workM'),
    rest: clamp('rest'),
    cool: clamp('cool'),
  }
}
