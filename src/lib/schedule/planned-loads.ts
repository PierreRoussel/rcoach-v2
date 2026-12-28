/**
 * Charges prévues pour une date précise (séries, répétitions, kg), sans toucher au modèle.
 * Module pur partagé avec les functions Nhost (MCP) : aucun import « @/ ».
 */

export type PlannedSet = {
  setType: string
  weightKg: number | null
  reps: number | null
  durationSeconds: number | null
  restSeconds: number
  targetRpe: number | null
}

export type PlannedLine = {
  exerciseId: string
  exerciseName?: string | null
  /** Appareil de la ligne, pour retrouver les dernières charges ; jamais enregistré. */
  equipment?: string | null
  sets: PlannedSet[]
}

/** Seuls les exercices dont les séries diffèrent du modèle sont enregistrés. */
export type PlannedLoads = {
  version: 1
  /** Modèle visé : ignoré si la planification change ensuite de modèle. */
  templateId: string
  exercises: PlannedLine[]
}

export type PlannedLoadsByDate = Record<string, PlannedLoads>

export const PLANNED_MAX_SETS = 20

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

function nullableNumber(value: unknown): number | null {
  // Hasura peut renvoyer un `numeric` en chaîne.
  const parsed = typeof value === 'string' && value.trim() ? Number(value) : value
  return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : null
}

export function toPlannedSet(set: {
  setType?: string | null
  weightKg?: unknown
  reps?: unknown
  durationSeconds?: unknown
  restSeconds?: unknown
  targetRpe?: unknown
}): PlannedSet {
  return {
    setType: set.setType === 'warmup' || set.setType === 'failure' ? set.setType : 'normal',
    weightKg: nullableNumber(set.weightKg),
    reps: nullableNumber(set.reps),
    durationSeconds: nullableNumber(set.durationSeconds),
    restSeconds: nullableNumber(set.restSeconds) ?? 90,
    targetRpe: nullableNumber(set.targetRpe),
  }
}

export function parsePlannedLoads(value: unknown): PlannedLoads | null {
  if (!value || typeof value !== 'object') return null
  const record = value as Partial<PlannedLoads>
  if (record.version !== 1 || !record.templateId || !Array.isArray(record.exercises)) return null
  const exercises = record.exercises.flatMap((line) =>
    line && typeof line.exerciseId === 'string' && Array.isArray(line.sets) && line.sets.length > 0
      ? [
          {
            exerciseId: line.exerciseId,
            exerciseName: typeof line.exerciseName === 'string' ? line.exerciseName : null,
            sets: line.sets.map(toPlannedSet),
          },
        ]
      : [],
  )
  return exercises.length > 0 ? { version: 1, templateId: record.templateId, exercises } : null
}

/** Charges prévues ce jour-là, si elles visent bien le modèle de l'occurrence. */
export function plannedLoadsForDate(
  byDate: unknown,
  date: string,
  templateId: string | null | undefined,
): PlannedLoads | null {
  if (!byDate || typeof byDate !== 'object' || !DATE_PATTERN.test(date)) return null
  const planned = parsePlannedLoads((byDate as Record<string, unknown>)[date])
  return planned && planned.templateId === templateId ? planned : null
}

/** Ligne prévue pour chaque ligne du modèle ; un exercice présent deux fois est apparié dans l'ordre. */
export function matchPlannedLines(
  lines: Array<{ exerciseId: string }>,
  planned: PlannedLoads | null | undefined,
): Array<PlannedLine | null> {
  const remaining = [...(planned?.exercises ?? [])]
  return lines.map((line) => {
    const index = remaining.findIndex((entry) => entry.exerciseId === line.exerciseId)
    return index >= 0 ? remaining.splice(index, 1)[0]! : null
  })
}

type MergeableSet = Omit<Partial<PlannedSet>, 'setType'> & {
  setIndex: number
  repsMax?: number | null
  targetPercent1rm?: number | null
  isAmrap?: boolean
}

/**
 * Séries prévues posées sur celles du modèle : les consignes (tempo, distance…) restent,
 * sauf celles que la nouvelle valeur contredit (fourchette de reps, AMRAP, % du 1RM).
 */
export function applyPlannedLoads<
  S extends MergeableSet & { setType?: string },
  L extends { exerciseId: string; sets: S[] },
>(lines: L[], planned: PlannedLoads | null | undefined): L[] {
  const matches = matchPlannedLines(lines, planned)
  return lines.map((line, index) => {
    const match = matches[index]
    if (!match) return line
    return {
      ...line,
      sets: match.sets.map((set, setIndex) => {
        const base = line.sets[Math.min(setIndex, line.sets.length - 1)]
        const next = { ...base, ...set, setIndex, usesGlobalRest: false }
        if (!base || base.reps !== set.reps) {
          next.repsMax = null
          next.isAmrap = false
        }
        if (!base || base.weightKg !== set.weightKg) next.targetPercent1rm = null
        return next as unknown as S
      }),
    }
  })
}

export function samePlannedSets(a: PlannedSet[], b: PlannedSet[]): boolean {
  return JSON.stringify(a.map(toPlannedSet)) === JSON.stringify(b.map(toPlannedSet))
}

/**
 * Ne garde que les lignes différentes du modèle ; `null` si rien ne change.
 * Un exercice en double est enregistré en entier dès qu'une de ses lignes change (appariement dans l'ordre).
 */
export function buildPlannedLoads(
  templateId: string,
  base: PlannedLine[],
  edited: PlannedLine[],
): PlannedLoads | null {
  const changedIds = new Set(
    edited
      .filter((line, index) => !samePlannedSets(line.sets, base[index]?.sets ?? []))
      .map((line) => line.exerciseId),
  )
  if (changedIds.size === 0) return null
  return {
    version: 1,
    templateId,
    exercises: edited
      .filter((line) => changedIds.has(line.exerciseId) && line.sets.length > 0)
      .map((line) => ({
        exerciseId: line.exerciseId,
        exerciseName: line.exerciseName ?? null,
        sets: line.sets.map(toPlannedSet),
      })),
  }
}

/** « 5 × 8 à 60 kg » : remplace les séries de travail, garde l'échauffement et le repos. */
export function fillWorkingSets(
  sets: PlannedSet[],
  target: { count: number; reps: number | null; weightKg: number | null },
): PlannedSet[] {
  const warmups = sets.filter((set) => set.setType === 'warmup')
  const working = sets.filter((set) => set.setType !== 'warmup')
  const count = Math.min(PLANNED_MAX_SETS - warmups.length, Math.max(1, Math.round(target.count)))
  return [
    ...warmups,
    ...Array.from({ length: count }, (_, index) => ({
      ...(working[Math.min(index, working.length - 1)] ?? toPlannedSet({})),
      ...(target.reps != null ? { reps: target.reps } : {}),
      ...(target.weightKg != null ? { weightKg: target.weightKg } : {}),
    })),
  ]
}

/** Reprend les séries de travail de la dernière fois ; échauffement, repos et RPE cible restent. */
export function reuseLastLoads(sets: PlannedSet[], last: PlannedSet[]): PlannedSet[] {
  const warmups = sets.filter((set) => set.setType === 'warmup')
  const working = sets.filter((set) => set.setType !== 'warmup')
  const done = last.filter((set) => set.setType !== 'warmup')
  if (done.length === 0) return sets
  return [
    ...warmups,
    ...done.map((set, index) => {
      const base = working[Math.min(index, working.length - 1)]
      return {
        ...set,
        setType: base?.setType ?? 'normal',
        restSeconds: base?.restSeconds ?? set.restSeconds,
        targetRpe: base?.targetRpe ?? null,
      }
    }),
  ].slice(0, PLANNED_MAX_SETS)
}

/** Séance ponctuelle déplacée à une autre date : ses charges prévues la suivent. */
export function movedPlannedLoads(
  before: { recurrence_type: string; scheduled_date: string | null; planned_loads?: unknown },
  after: { recurrence_type: string; scheduled_date: string | null },
): { planned_loads?: PlannedLoadsByDate } {
  const from = before.scheduled_date
  const to = after.scheduled_date
  if (before.recurrence_type !== 'once' || after.recurrence_type !== 'once') return {}
  if (!from || !to || from === to || !before.planned_loads) return {}
  const loads = parsePlannedLoads((before.planned_loads as Record<string, unknown>)[from])
  return loads ? { planned_loads: { [to]: loads } } : {}
}
