/**
 * Journal GPS → distance, kilomètres, allure et dessin. Jumeau de `Track.kt`
 * (`packages/capacitor-activity-tracker`) : les deux lisent les mêmes lignes et passent les mêmes
 * essais (`vectors/`). Toute règle change des deux côtés.
 *
 * Lignes : `R,ms` départ ou reprise, `P,ms` pause, `F,ms,lat,lng,précision` point, `E,ms` étape finie.
 */
const MAX_ACCURACY = 30
const MIN_STEP = 5
const GAP_SECONDS = 30
const MAX_REJECTED = 5
const PACE_SECONDS = 30
const PACE_MIN_SECONDS = 10
const PACE_MIN_METERS = 10
const EARTH = 6_371_008.8
export const LOST_MS = 10_000
export const KILOMETER = 1_000

export type LatLng = { lat: number; lng: number }
/** Ligne continue ; `estimated` : trait droit par-dessus un trou de signal. */
export type TrackSegment = { points: LatLng[]; estimated?: boolean }

type Fix = LatLng & { t: number }
type Mark = { active: number; meters: number }

const radians = (degrees: number) => (degrees * Math.PI) / 180

export function distanceBetween(a: LatLng, b: LatLng): number {
  const lat1 = radians(a.lat)
  const lat2 = radians(b.lat)
  const dLat = Math.sin((lat2 - lat1) / 2)
  const dLng = Math.sin(radians(b.lng - a.lng) / 2)
  return 2 * EARTH * Math.asin(Math.min(1, Math.sqrt(dLat * dLat + Math.cos(lat1) * Math.cos(lat2) * dLng * dLng)))
}

export class Track {
  meters = 0
  gapMeters = 0
  lastFixAt: number | null = null
  /** Temps actif (s) à chaque kilomètre franchi. */
  kilometers: number[] = []
  segments: TrackSegment[] = []

  private runningSince: number | null = null
  private activeBefore = 0
  private last: Fix | null = null
  private anchor: Fix | null = null
  private rejected = 0
  private paceFrom = 0
  /** Distance au fil du temps actif, pour l'allure et les étapes en mètres. */
  private curve: Mark[] = []
  private readonly maxSpeed: number

  constructor(maxSpeed: number) {
    this.maxSpeed = maxSpeed
  }

  get laps(): number[] {
    return this.kilometers.map((at, index) => Math.round(at) - Math.round(this.kilometers[index - 1] ?? 0))
  }

  active(at: number): number {
    return (this.activeBefore + (this.runningSince === null ? 0 : Math.max(0, at - this.runningSince))) / 1_000
  }

  push(line: string) {
    const [kind, ...rest] = line.split(',')
    if (rest.length === 0 || rest[0] === '') return
    const t = Number(rest[0])
    if (!Number.isFinite(t)) return
    if (kind === 'R' && this.runningSince === null) {
      this.runningSince = t
      this.cut()
    } else if (kind === 'P' && this.runningSince !== null) {
      this.activeBefore += Math.max(0, t - this.runningSince)
      this.runningSince = null
      this.cut()
    } else if (kind === 'F' && rest.length >= 4) {
      const [lat, lng, accuracy] = rest.slice(1, 4).map(Number) as [number, number, number]
      if ([lat, lng, accuracy].every(Number.isFinite)) this.fix({ t, lat, lng }, accuracy)
    }
  }

  private cut() {
    this.last = null
    this.anchor = null
    this.rejected = 0
    this.paceFrom = this.curve.length
  }

  private fix(fix: Fix, accuracy: number) {
    if (this.runningSince === null || fix.t < this.runningSince || accuracy > MAX_ACCURACY) return
    const { last, anchor } = this
    if (!last || !anchor) {
      this.restart(fix)
      return
    }
    if (fix.t <= last.t) return
    const dt = (fix.t - last.t) / 1_000
    const gap = dt >= GAP_SECONDS
    if (distanceBetween(last, fix) / dt > this.maxSpeed) {
      this.rejected += 1
      // Le point de départ était faux, ou le trou est impossible à relier : on repart d'ici.
      if (gap || this.rejected >= MAX_REJECTED) this.restart(fix)
      return
    }
    this.rejected = 0
    this.last = fix
    this.lastFixAt = fix.t
    const step = distanceBetween(anchor, fix)
    if (!gap && step < Math.max(MIN_STEP, accuracy / 2)) return
    if (gap) {
      this.gapMeters += step
      this.paceFrom = this.curve.length
      this.segments.push({ points: [anchor, fix], estimated: true }, { points: [fix] })
    } else {
      this.segments.at(-1)!.points.push(fix)
    }
    this.advance(anchor, fix, step)
    this.anchor = fix
  }

  private restart(fix: Fix) {
    this.last = fix
    this.anchor = fix
    this.lastFixAt = fix.t
    this.rejected = 0
    this.paceFrom = this.curve.length
    this.curve.push({ active: this.active(fix.t), meters: this.meters })
    this.segments.push({ points: [fix] })
  }

  private advance(from: Fix, to: Fix, step: number) {
    const start = this.active(from.t)
    const end = this.active(to.t)
    const before = this.meters
    this.meters += step
    for (let next = (this.kilometers.length + 1) * KILOMETER; next <= this.meters; next += KILOMETER) {
      this.kilometers.push(start + (end - start) * ((next - before) / step))
    }
    this.curve.push({ active: end, meters: this.meters })
    while (this.curve.length - this.paceFrom > 2 && this.curve[this.paceFrom + 1]!.active <= end - PACE_SECONDS) {
      this.paceFrom += 1
    }
  }

  lost(now: number): boolean {
    return this.lastFixAt !== null && now - this.lastFixAt >= LOST_MS
  }

  /** Vitesse (m/s) des 30 dernières secondes ; null à l'arrêt, au départ ou sans signal. */
  speed(now: number): number | null {
    const first = this.curve[this.paceFrom]
    if (!first || this.lost(now)) return null
    const seconds = Math.min(this.active(now) - first.active, PACE_SECONDS + 10)
    const covered = this.meters - first.meters
    return seconds < PACE_MIN_SECONDS || covered < PACE_MIN_METERS ? null : covered / seconds
  }

  /** Mètres déjà faits après `active` secondes de séance. */
  metersAt(active: number): number {
    let low = 0
    let high = this.curve.length
    while (low < high) {
      const middle = (low + high) >> 1
      if (this.curve[middle]!.active <= active) low = middle + 1
      else high = middle
    }
    const before = this.curve[low - 1]
    const after = this.curve[low]
    if (!before) return 0
    if (!after || after.active === before.active) return before.meters
    return before.meters + ((after.meters - before.meters) * (active - before.active)) / (after.active - before.active)
  }
}
