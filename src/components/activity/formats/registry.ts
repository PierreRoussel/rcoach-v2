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

/** Format inconnu (séance créée par une version plus récente) : affichage libre. */
export function activityFormat(format: string): ActivityFormatDefinition {
  return FORMATS[format as ActivityFormat] ?? freeFormat
}
