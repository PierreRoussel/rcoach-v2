/**
 * Lecture déterministe des notations de séries courantes :
 * « 4x8 », « 3x8-12 », « 12/10/8/6 », « 3 séries de 10 », « @80kg »,
 * « 75 % », « RPE 8 », « tempo 3-1-1-0 », « repos 90 s », « 20 min », « 500 m ».
 * Utilisée par le gabarit Excel et le parseur de texte local (sans LLM).
 */
import type { ImportedSet } from '@/lib/session-import/schema'

export const LB_TO_KG = 0.4536

export function roundToHalf(value: number) {
  return Math.round(value * 2) / 2
}

export function lbToKg(value: number) {
  return roundToHalf(value * LB_TO_KG)
}

function toNumber(raw: string) {
  return Number.parseFloat(raw.replace(',', '.'))
}

export function emptySet(overrides: Partial<ImportedSet> = {}): ImportedSet {
  return {
    set_type: 'normal',
    reps: null,
    reps_max: null,
    is_amrap: false,
    weight_kg: null,
    weight_unit_source: null,
    target_percent_1rm: null,
    duration_seconds: null,
    distance_m: null,
    rest_seconds: null,
    target_rpe: null,
    tempo: null,
    copied: false,
    ...overrides,
  }
}

/** « 3-1-1-0 », « 3110 », « 20X0 » → « 3110 ». */
export function parseTempo(raw: string): string | null {
  const compact = raw.toUpperCase().replace(/[\s\-/.:]/g, '')
  return /^[0-9X]{4}$/.test(compact) ? compact : null
}

/** « 90 », « 90s », « 1'30 », « 1:30 », « 2 min », « 1min30 » → secondes. */
export function parseDurationToSeconds(raw: string): number | null {
  const value = raw.trim().toLowerCase().replace(',', '.')
  if (!value) return null

  const minutesOnly = value.match(/^(\d+(?:\.\d+)?)\s*['’]$/)
  if (minutesOnly) return Math.round(Number.parseFloat(minutesOnly[1]!) * 60)

  const mShort = value.match(/^(\d+)\s*m\s*(\d{1,2})$/)
  if (mShort) return Number(mShort[1]) * 60 + Number(mShort[2])

  const colon = value.match(/^(\d+)\s*[:'’]\s*(\d{1,2})(?:\s*(?:"|''|s))?$/)
  if (colon) return Number(colon[1]) * 60 + Number(colon[2])

  const minSec = value.match(/^(\d+(?:\.\d+)?)\s*(?:min(?:utes?)?|mn)\s*(\d{1,2})?\s*(?:s|sec)?$/)
  if (minSec) return Math.round(Number.parseFloat(minSec[1]!) * 60) + (minSec[2] ? Number(minSec[2]) : 0)

  const hours = value.match(/^(\d+(?:\.\d+)?)\s*h$/)
  if (hours) return Math.round(toNumber(hours[1]!) * 3600)

  const seconds = value.match(/^(\d+(?:\.\d+)?)\s*(?:s|sec|secs|secondes?|"|'')?$/)
  if (seconds) return Math.round(toNumber(seconds[1]!))

  return null
}

export type RepsSpec = {
  reps: number | null
  repsMax: number | null
  isAmrap: boolean
}

/** « 8 », « 8-12 », « 8 à 12 », « AMRAP », « max » → reps. */
export function parseRepsSpec(raw: string): RepsSpec | null {
  const value = raw.trim().toLowerCase()
  if (!value) return null
  if (/^(amrap|max(?:\s*reps)?|échec|echec)$/.test(value)) {
    return { reps: null, repsMax: null, isAmrap: true }
  }

  const range = value.match(/^(\d+)\s*(?:-|–|à|a|to)\s*(\d+)$/)
  if (range) {
    const low = Number(range[1])
    const high = Number(range[2])
    return high > low
      ? { reps: low, repsMax: high, isAmrap: false }
      : { reps: low, repsMax: null, isAmrap: false }
  }

  const single = value.match(/^(\d+)\+?$/)
  if (single) {
    return { reps: Number(single[1]), repsMax: null, isAmrap: value.endsWith('+') }
  }

  return null
}

export type LoadSpec = {
  weightKg: number | null
  unit: 'kg' | 'lb' | null
  percent1rm: number | null
}

/** « 80 », « 80kg », « 175 lb », « 75 % », « PDC » → charge. */
export function parseLoadSpec(raw: string): LoadSpec | null {
  const value = raw.trim().toLowerCase().replace(/^@\s*/, '')
  if (!value || value === '?') return null
  if (/^(pdc|poids du corps|bw|bodyweight)$/.test(value)) {
    return { weightKg: null, unit: null, percent1rm: null }
  }

  const percent = value.match(/^(\d+(?:[.,]\d+)?)\s*%(?:\s*(?:1rm|rm))?$/)
  if (percent) {
    return { weightKg: null, unit: null, percent1rm: toNumber(percent[1]!) }
  }

  const lb = value.match(/^(\d+(?:[.,]\d+)?)\s*(?:lb|lbs)$/)
  if (lb) {
    return { weightKg: lbToKg(toNumber(lb[1]!)), unit: 'lb', percent1rm: null }
  }

  const kg = value.match(/^(\d+(?:[.,]\d+)?)\s*(?:kg|kgs)?$/)
  if (kg) {
    return { weightKg: toNumber(kg[1]!), unit: 'kg', percent1rm: null }
  }

  return null
}

/** « 500 m », « 2 km », « 1 mile » → mètres. */
export function parseDistanceToMeters(raw: string): number | null {
  const value = raw.trim().toLowerCase().replace(',', '.')
  const match = value.match(/^(\d+(?:\.\d+)?)\s*(m|km|mi|miles?)$/)
  if (!match) return null
  const amount = Number.parseFloat(match[1]!)
  const unit = match[2]!
  if (unit === 'm') return Math.round(amount)
  if (unit === 'km') return Math.round(amount * 1000)
  return Math.round(amount * 1609.344)
}

/**
 * Développe la partie « séries × reps » :
 * « 4x8 », « 4 x 8-12 », « 3 séries de 10 », « 12/10/8/6 », « 5/5/5 », « 3xAMRAP ».
 */
export function expandSetsNotation(raw: string): RepsSpec[] | null {
  const value = raw.trim().toLowerCase()

  const crossed = value.match(
    /^(\d+)\s*(?:x|×|\*)\s*(\d+(?:\s*(?:-|–|à)\s*\d+)?\+?|amrap|max)$/,
  )
  if (crossed) {
    const count = Number(crossed[1])
    const spec = parseRepsSpec(crossed[2]!)
    if (!spec || count < 1) return null
    return Array.from({ length: count }, () => ({ ...spec }))
  }

  const french = value.match(
    /^(\d+)\s*(?:séries?|series?|sets?|tours?)\s*(?:de|of|x)\s*(\d+(?:\s*(?:-|–|à)\s*\d+)?|amrap|max)(?:\s*(?:reps?|répétitions?|rép\.?))?$/,
  )
  if (french) {
    const count = Number(french[1])
    const spec = parseRepsSpec(french[2]!)
    if (!spec) return null
    return Array.from({ length: count }, () => ({ ...spec }))
  }

  if (/^\d+(?:\s*\/\s*\d+)+$/.test(value)) {
    return value.split('/').map((part) => ({
      reps: Number(part.trim()),
      repsMax: null,
      isAmrap: false,
    }))
  }

  return null
}

/** Applique une liste de charges (« 60/70/80 ») aux séries ; recopie la dernière si besoin. */
export function applyLoadsToSets(sets: ImportedSet[], loads: LoadSpec[]) {
  if (loads.length === 0) return sets
  return sets.map((set, index) => {
    const load = loads[Math.min(index, loads.length - 1)]!
    return {
      ...set,
      weight_kg: load.weightKg ?? set.weight_kg,
      weight_unit_source: load.unit ?? set.weight_unit_source,
      target_percent_1rm: load.percent1rm ?? set.target_percent_1rm,
      copied: set.copied || (index >= loads.length && loads.length > 1),
    }
  })
}

export function repsSpecToSet(spec: RepsSpec, overrides: Partial<ImportedSet> = {}) {
  return emptySet({
    reps: spec.reps,
    reps_max: spec.repsMax,
    is_amrap: spec.isAmrap,
    ...overrides,
  })
}
