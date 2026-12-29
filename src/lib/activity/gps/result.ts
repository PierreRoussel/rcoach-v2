import type { ActivityDraft } from '@/lib/activity/types'

/** Ce que le GPS a mesuré, gardé dans `draft.fields.gps`. Aucune position ici : elles restent dans leur fichier. */
export type GpsResult = {
  m: number
  /** Secondes de chaque kilomètre fini. */
  laps: number[]
  /** Mètres estimés en ligne droite, faute de signal. */
  gapM: number
  /** Dernier geste repris du téléphone verrouillé (epoch ms). */
  at: number
}

/** `on` : suivi en cours. `stopped` : commencé en GPS, puis continué sans. */
export type GpsMode = 'none' | 'on' | 'stopped'

export function gpsMode(draft: Pick<ActivityDraft, 'setup' | 'fields'> | null | undefined): GpsMode {
  if (draft?.setup?.gps !== true) return 'none'
  return draft.fields.gpsOff === true ? 'stopped' : 'on'
}

const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0

export function gpsResult(draft: Pick<ActivityDraft, 'setup' | 'fields'> | null | undefined): GpsResult | null {
  if (gpsMode(draft) === 'none') return null
  const value = draft!.fields.gps as Partial<GpsResult> | undefined
  return {
    m: isCount(value?.m) ? value.m : 0,
    laps: Array.isArray(value?.laps) ? value.laps.filter((lap) => isCount(lap) && lap > 0) : [],
    gapM: isCount(value?.gapM) ? value.gapM : 0,
    at: isCount(value?.at) ? value.at : 0,
  }
}
