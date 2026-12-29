import type { FieldsContext } from '@/components/activity/formats/contract'
import { formatActivityDuration } from '@/lib/activity/format'
import { activityMarks } from '@/lib/activity/session'
import type { ActivityDraft, ActivityFields, ActivityResult, ActivityView, WorkoutActivity } from '@/lib/activity/types'
import { countLabel } from '@/lib/i18n/plural'

export const MOMENT = 'moment'
const MAX_MOMENTS = 100
const DAY_MS = 86_400_000

/** Clés enregistrées en base : ne jamais les renommer. `few` : qui a le moins travaillé. */
export const ZONES = [
  { key: 'core', label: 'Centre', few: 'Le centre a' },
  { key: 'back', label: 'Dos', few: 'Le dos a' },
  { key: 'hips', label: 'Hanches', few: 'Les hanches ont' },
  { key: 'legs', label: 'Jambes', few: 'Les jambes ont' },
  { key: 'arms', label: 'Bras', few: 'Les bras ont' },
  { key: 'mobility', label: 'Souplesse', few: 'La souplesse a' },
] as const
export type ZoneKey = (typeof ZONES)[number]['key']
export type Zones = Partial<Record<ZoneKey, number>>

const LEVEL_WORDS = ['pas noté', 'un peu', 'bien', 'beaucoup'] as const
export const MAX_LEVEL = 3

export function levelWord(level = 0): string {
  return LEVEL_WORDS[level] ?? LEVEL_WORDS[0]
}

type Style = { key: string; label: string; springs?: boolean }

/** Styles par sport. Clés enregistrées en base : ne jamais les renommer. */
const STYLES: Record<string, readonly Style[]> = {
  yoga: [
    { key: 'vinyasa', label: 'Vinyasa' },
    { key: 'hatha', label: 'Hatha' },
    { key: 'ashtanga', label: 'Ashtanga' },
    { key: 'yin', label: 'Yin' },
    { key: 'power', label: 'Power' },
    { key: 'restorative', label: 'Restauratif' },
    { key: 'nidra', label: 'Nidra' },
    { key: 'hot', label: 'Yoga chaud' },
  ],
  pilates: [
    { key: 'mat', label: 'Tapis' },
    { key: 'reformer', label: 'Reformer', springs: true },
    { key: 'chair', label: 'Chaise', springs: true },
    { key: 'cadillac', label: 'Cadillac', springs: true },
    { key: 'props', label: 'Petit matériel' },
  ],
  barre: [
    { key: 'classic', label: 'Classique' },
    { key: 'fitness', label: 'Fitness' },
    { key: 'cardio', label: 'Cardio' },
  ],
  stretching: [
    { key: 'flexibility', label: 'Souplesse' },
    { key: 'mobility', label: 'Mobilité' },
    { key: 'recovery', label: 'Récupération' },
  ],
  dance: [
    { key: 'salsa', label: 'Salsa' },
    { key: 'hip_hop', label: 'Hip-hop' },
    { key: 'ballet', label: 'Classique' },
    { key: 'contemporary', label: 'Contemporain' },
    { key: 'afro', label: 'Afro' },
    { key: 'dance_fitness', label: 'Danse fitness' },
  ],
  step: [
    { key: 'step', label: 'Step' },
    { key: 'cardio', label: 'Cardio' },
    { key: 'strength', label: 'Renforcement' },
    { key: 'boxing_fitness', label: 'Boxe fitness' },
  ],
  aqua: [
    { key: 'aquagym', label: 'Aquagym' },
    { key: 'aquabike', label: 'Aquabike' },
    { key: 'aquabox', label: 'Aquaboxe' },
  ],
}

export function classStyles(sportKey: string): readonly Style[] {
  return STYLES[sportKey] ?? []
}

/** Champs de texte libres et leur longueur maximale. */
export const TEXT_LIMITS = { teacher: 60, place: 60, springs: 80, note: 500 } as const
export type TextKey = keyof typeof TEXT_LIMITS
const TEXT_KEYS = Object.keys(TEXT_LIMITS) as TextKey[]
export const MOMENT_LABEL_LIMIT = 40

function text(value: unknown, limit: number): string | undefined {
  return (typeof value === 'string' && value.trim().slice(0, limit)) || undefined
}

function readZones(value: unknown): Zones {
  if (!value || typeof value !== 'object') return {}
  const levels = value as Record<string, unknown>
  return Object.fromEntries(
    ZONES.flatMap(({ key }) => {
      const level = levels[key]
      return typeof level === 'number' && Number.isInteger(level) && level >= 1 && level <= MAX_LEVEL ? [[key, level]] : []
    }),
  )
}

export type ClassMoment = { t: number; label?: string }
export type ClassInfo = { style?: string; zones: Zones } & Partial<Record<TextKey, string>>

function readInfo(source: Record<string, unknown>): ClassInfo {
  const info: ClassInfo = { zones: readZones(source.zones), style: text(source.style, 40) }
  for (const key of TEXT_KEYS) info[key] = text(source[key], TEXT_LIMITS[key])
  return info
}

/** Relit une séance enregistrée ; un détail ancien (v 1) ou abîmé donne des champs vides. */
export function classInfo(activity: Pick<ActivityView, 'details'>): ClassInfo & { moments: ClassMoment[] } {
  const { moments } = activity.details
  return {
    ...readInfo(activity.details),
    moments: Array.isArray(moments)
      ? moments.flatMap((moment: { t?: unknown; label?: unknown } | null) =>
          typeof moment?.t === 'number' ? [{ t: moment.t, label: text(moment.label, MOMENT_LABEL_LIMIT) }] : [],
        )
      : [],
  }
}

export const fieldsInfo = (fields: ActivityFields): ClassInfo => readInfo(fields)

export type DraftMoment = { key: string; t: number }

/** Moments du brouillon ; la clé porte l'instant, pour qu'un nom ne passe pas à un autre moment. */
export function draftMoments(draft: ActivityDraft | undefined): DraftMoment[] {
  if (!draft) return []
  return activityMarks(draft.events, MOMENT)
    .slice(0, MAX_MOMENTS)
    .map(({ t }, index) => ({ key: `${index}:${t}`, t }))
}

export function momentLabels(fields: ActivityFields): Record<string, unknown> {
  return fields.labels && typeof fields.labels === 'object' ? (fields.labels as Record<string, unknown>) : {}
}

export function styleHasSprings(sportKey: string, style: string | undefined): boolean {
  return classStyles(sportKey).some(({ key, springs }) => key === style && springs === true)
}

export function buildClassResult({ sportKey, draft, fields }: FieldsContext & { fields: ActivityFields }): ActivityResult {
  const { zones, ...info } = fieldsInfo(fields)
  // Ressorts saisis puis style changé : le champ n'est plus à l'écran, il ne part pas.
  if (!styleHasSprings(sportKey, info.style)) delete info.springs
  const labels = momentLabels(fields)
  const moments = draftMoments(draft).map(({ key, t }) => {
    const label = text(labels[key], MOMENT_LABEL_LIMIT)
    return label ? { t, label } : { t }
  })
  const filled = Object.fromEntries(Object.entries(info).filter(([, value]) => value !== undefined))
  return {
    details: {
      v: 2,
      ...filled,
      ...(Object.keys(zones).length > 0 ? { zones } : {}),
      ...(moments.length > 0 ? { moments } : {}),
    },
  }
}

/** « Comme la dernière fois » : ce qui est déjà saisi n'est jamais remplacé. */
export function fillFromLast(fields: ActivityFields, last: Pick<ActivityView, 'details'>): ActivityFields {
  const current = fieldsInfo(fields)
  const { style, teacher, place, springs } = classInfo(last)
  // Les ressorts vont avec la machine : pas de ressorts de Reformer sur un cours au tapis.
  const sameStyle = !current.style || current.style === style
  const next = { style, teacher, place, springs: sameStyle ? springs : undefined }
  return Object.fromEntries(
    Object.entries(next).filter(([key, value]) => value && !current[key as keyof typeof next]),
  )
}

export function styleLabel(activity: Pick<ActivityView, 'sport_key' | 'details'>): string | undefined {
  const { style } = classInfo(activity)
  return classStyles(activity.sport_key).find(({ key }) => key === style)?.label
}

export function classSummary(activity: ActivityView): string {
  const { teacher, moments } = classInfo(activity)
  const style = styleLabel(activity)
  const extra =
    [style, teacher && `avec ${teacher}`].filter(Boolean).join(' ') ||
    (moments.length > 0 ? countLabel(moments.length, 'moment marqué', 'moments marqués') : '')
  const duration = formatActivityDuration(activity.moving_seconds)
  return extra ? `${duration}, ${extra}` : duration
}

/** Cours du même sport sur les 30 jours qui précèdent, celui-ci compris. */
export function recentClasses(activity: WorkoutActivity, previous: readonly WorkoutActivity[]): number {
  const end = Date.parse(activity.workout?.started_at ?? '')
  if (!Number.isFinite(end)) return 0
  return 1 + previous.filter(({ workout }) => end - Date.parse(workout?.started_at ?? '') <= 30 * DAY_MS).length
}

/** Zone la moins travaillée des cinq derniers cours : au moins trois notés, et pas d'égalité. */
export function leastWorkedZone(classes: readonly Pick<ActivityView, 'details'>[]) {
  const rated = classes
    .slice(0, 5)
    .map((item) => classInfo(item).zones)
    .filter((zones) => Object.keys(zones).length > 0)
  if (rated.length < 3) return null
  const totals = ZONES.map((zone) => ({
    zone,
    total: rated.reduce((sum, zones) => sum + (zones[zone.key] ?? 0), 0),
  })).sort((left, right) => left.total - right.total)
  return totals[0]!.total < totals[1]!.total ? totals[0]!.zone : null
}

const PETAL_SECONDS = 600
export const PETALS = 6

/** Croissance (0 à 1) de chaque pétale : un par dizaine de minutes, deux couronnes au plus. */
export function petalGrowth(seconds: number): number[] {
  const count = Math.min(PETALS * 2, Math.max(1, Math.ceil(seconds / PETAL_SECONDS)))
  return Array.from({ length: count }, (_, index) => Math.min(1, Math.max(0, seconds / PETAL_SECONDS - index)))
}
