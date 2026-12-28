import { differenceInCalendarDays, isValid, parseISO } from 'date-fns'
import { z } from 'zod'

import { BREAK_DAYS, MIN_CYCLE_DAYS } from '@/lib/cycle/cycle'
import { sortPeriods } from '@/lib/cycle/periods'
import type { Period, PrivateData } from '@/lib/cycle/private-store'
import { NOTHING_TO_REPORT, SYMPTOMS } from '@/lib/cycle/symptoms'

export const COPY_FORMAT = 'rcoach-copie'
export const COPY_VERSION = 1
export const COPY_MAX_BYTES = 1024 * 1024

const SETTINGS = ['estimateEnabled', 'showElsewhere', 'heavy', 'paused', 'pausedOn', 'declareSkipped'] as const
type CopyData = Pick<PrivateData, 'periods' | 'symptoms' | 'declared' | 'gapAnswers' | (typeof SETTINGS)[number]>

export const copyFilename = (today: string) => `rcoach-copie-${today}.json`

/** Copie de transfert : ni e-mail, ni identifiant de compte. */
export function buildCopy(data: CopyData, today: string): string {
  return `${JSON.stringify({
    format: COPY_FORMAT,
    version: COPY_VERSION,
    created_on: today,
    periods: sortPeriods(data.periods),
    symptoms: data.symptoms,
    declared: data.declared,
    gapAnswers: data.gapAnswers,
    settings: Object.fromEntries(SETTINGS.map((key) => [key, data[key]])),
  }, null, 2)}\n`
}

function copySchema(today: string) {
  const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((key) => isValid(parseISO(key)) && key <= today)
  const length = z.number().int().min(MIN_CYCLE_DAYS).max(BREAK_DAYS)
  return z.object({
    format: z.literal(COPY_FORMAT),
    version: z.literal(COPY_VERSION),
    periods: z.array(
      z.object({ start: day, end: day.nullable() }).refine(({ start, end }) => !end || end >= start),
    ).max(1000),
    symptoms: z.record(day, z.array(z.enum(SYMPTOMS as [string, ...string[]])).max(SYMPTOMS.length)),
    declared: z.object({ shortest: length, longest: length }).refine((r) => r.longest >= r.shortest).nullable(),
    gapAnswers: z.record(day, z.enum(['missed', 'real'])),
    settings: z.object({
      estimateEnabled: z.boolean(), showElsewhere: z.boolean(), heavy: z.boolean(),
      paused: z.boolean(), pausedOn: day.nullable(), declareSkipped: z.boolean(),
    }),
  })
}

/** Contenu vérifié d'une copie, ou `null` : un fichier invalide ne change rien. */
export function parseCopy(text: string, today: string): CopyData | null {
  if (new TextEncoder().encode(text).length > COPY_MAX_BYTES) return null
  try {
    const result = copySchema(today).safeParse(JSON.parse(text))
    if (!result.success) return null
    const { settings, periods, symptoms, declared, gapAnswers } = result.data
    return { ...settings, periods: sortPeriods(periods), symptoms, declared, gapAnswers }
  } catch {
    return null
  }
}

const sameEpisode = (a: Period, b: Period) =>
  Math.abs(differenceInCalendarDays(parseISO(a.start), parseISO(b.start))) < MIN_CYCLE_DAYS
const identical = (a: Period, b: Period) => a.start === b.start && a.end === b.end

/** Règles du fichier qui contredisent celles du téléphone. */
export function copyConflicts(existing: Period[], imported: Period[]): Period[] {
  return imported.filter(
    (period) => !existing.some((own) => identical(own, period)) && existing.some((own) => sameEpisode(own, period)),
  )
}

/** Fusion par date. En cas de contradiction, la version choisie par la personne l'emporte. */
export function mergeCopy(
  current: CopyData & { active: boolean },
  copy: CopyData,
  keep: 'phone' | 'file',
): CopyData {
  const first = keep === 'file' ? copy.periods : current.periods
  const second = keep === 'file' ? current.periods : copy.periods
  const periods = sortPeriods([...first, ...second.filter((period) => !first.some((own) => sameEpisode(own, period)))])
  const symptoms: Record<string, string[]> = { ...current.symptoms }
  for (const [day, names] of Object.entries(copy.symptoms)) {
    const all = [...new Set([...(symptoms[day] ?? []), ...names])]
    symptoms[day] = all.length > 1 ? all.filter((name) => name !== NOTHING_TO_REPORT) : all
  }
  // Nouveau téléphone : les réglages du fichier. Suivi déjà en place : ceux du téléphone restent.
  const settings = current.active ? current : copy
  return {
    periods,
    symptoms,
    declared: current.declared ?? copy.declared,
    gapAnswers: { ...copy.gapAnswers, ...current.gapAnswers },
    estimateEnabled: settings.estimateEnabled,
    showElsewhere: settings.showElsewhere,
    heavy: settings.heavy,
    paused: settings.paused,
    pausedOn: settings.pausedOn,
    declareSkipped: settings.declareSkipped,
  }
}
