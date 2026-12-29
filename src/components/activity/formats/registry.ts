import { classFormat } from '@/components/activity/formats/class'
import type { ActivityFormatDefinition } from '@/components/activity/formats/contract'
import { distanceFormat } from '@/components/activity/formats/distance'
import { freeFormat } from '@/components/activity/formats/free'
import { matchFormat } from '@/components/activity/formats/match'
import { wodFormat } from '@/components/activity/formats/wod'
import type { ActivityFormat } from '@/lib/activity/types'

const FORMATS: Record<ActivityFormat, ActivityFormatDefinition> = {
  distance: distanceFormat,
  wod: wodFormat,
  class: classFormat,
  match: matchFormat,
  free: freeFormat,
}

/** Ce sport passe-t-il par l'écran « Préparer » ? */
export function needsSetup(sport: { key: string; format: string }): boolean {
  const { Setup, hasSetup } = activityFormat(sport.format)
  return Setup !== undefined && (hasSetup?.(sport.key) ?? true)
}

/** Format inconnu (séance créée par une version plus récente) : affichage libre. */
export function activityFormat(format: string): ActivityFormatDefinition {
  return FORMATS[format as ActivityFormat] ?? freeFormat
}
