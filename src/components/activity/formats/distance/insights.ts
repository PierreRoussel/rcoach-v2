import { formatDistance, formatRate, rateUnit, rateValue, readDetails } from '@/components/activity/formats/distance/logic'
import type { DistanceProfile } from '@/components/activity/formats/distance/profile'
import type { ActivityView } from '@/lib/activity/types'

type Session = Pick<ActivityView, 'details' | 'distance_m' | 'moving_seconds'>

/** Meilleur temps sur `meters` : tours consécutifs ou partie rapide de cette longueur, jamais une estimation. */
export function bestEffort(session: Session, meters: number): number | null {
  const { laps, lapM, steps } = readDetails(session)
  const times = steps.flatMap(({ kind, m, s }) => (kind === 'fast' && m === meters ? [s] : []))
  if (lapM && meters % lapM === 0) {
    const count = meters / lapM
    for (let start = 0; start + count <= laps.length; start += 1) {
      times.push(laps.slice(start, start + count).reduce((sum, lap) => sum + lap, 0))
    }
  }
  return times.length > 0 ? Math.min(...times) : null
}

/** Meilleurs temps de la séance ; `isBest` seulement s'il y avait un temps à battre. */
export function sessionEfforts(session: Session, previous: readonly Session[], { efforts }: DistanceProfile) {
  return efforts.flatMap((meters) => {
    const seconds = bestEffort(session, meters)
    if (seconds === null) return []
    const before = previous.flatMap((item) => bestEffort(item, meters) ?? [])
    return [{ meters, seconds, isBest: before.length > 0 && seconds < Math.min(...before) }]
  })
}

/** Phrase sur la régularité, à partir de 4 tours de même longueur. */
export function regularity(laps: readonly number[], lapM: number | null, profile: DistanceProfile): string | null {
  if (!lapM || laps.length < 4) return null
  const half = Math.floor(laps.length / 2)
  const mean = (values: readonly number[]) => values.reduce((sum, lap) => sum + lap, 0) / values.length
  const first = mean(laps.slice(0, half))
  const second = mean(laps.slice(-half))
  if (Math.abs(second - first) / first < 0.02) return 'Allure régulière du début à la fin.'
  const gap = rateGap(rateValue(second, lapM, profile)!, rateValue(first, lapM, profile)!, profile)
  return `Seconde moitié plus ${second < first ? 'rapide' : 'lente'} de ${gap}.`
}

function rateGap(a: number, b: number, profile: DistanceProfile): string {
  const gap = Math.abs(a - b)
  return profile.rate === 'speed'
    ? `${formatRate(gap, profile)} km/h`
    : `${Math.round(gap)} s ${profile.per === 1_000 ? 'au km' : `aux ${profile.per} m`}`
}

/** Sortie la plus récente à 10 % près de la même distance. */
export function comparable<T extends Session>(session: Session, previous: readonly T[]): T | null {
  const meters = session.distance_m
  if (!meters) return null
  return previous.find(({ distance_m }) => distance_m && Math.abs(distance_m - meters) <= meters * 0.1) ?? null
}

export function compareRates(session: Session, other: Session, profile: DistanceProfile): string | null {
  const now = rateValue(session.moving_seconds, session.distance_m, profile)
  const before = rateValue(other.moving_seconds, other.distance_m, profile)
  if (now === null || before === null) return null
  if (formatRate(now, profile) === formatRate(before, profile)) return `Même rythme, ${formatRate(now, profile)} ${rateUnit(profile)}`
  const faster = profile.rate === 'speed' ? now > before : now < before
  return `${rateGap(now, before, profile)} plus ${faster ? 'vite' : 'lentement'}`
}

/** Plus longue sortie, à partir de deux sorties mesurées avant elle. */
export function longestNote(session: Session, previous: readonly Session[], profile: DistanceProfile): string | null {
  const before = previous.flatMap(({ distance_m }) => distance_m ?? [])
  const meters = session.distance_m
  if (!meters || before.length < 2 || meters <= Math.max(...before)) return null
  return `Ta plus longue distance sur tes ${before.length + 1} dernières séances : ${formatDistance(meters, profile)}.`
}
