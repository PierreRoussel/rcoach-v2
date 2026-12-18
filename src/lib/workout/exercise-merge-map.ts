import type { Exercise } from '@/lib/graphql/operations'
import type { ActiveExerciseDraft } from '@/lib/db/dexie'
import type { TemplateExerciseDraft } from '@/hooks/useWorkoutTemplates'
import { defaultLineEquipment } from '@/lib/workout/exercise-instance-key'
import {
  canonicalizeExerciseName,
  findExistingMovement,
} from '@/lib/workout/exercise-canonical-name'

export type ExerciseMergeRow = {
  old_id: string
  new_id: string
  /** Valeurs figées à la fusion (absentes avant migration). */
  old_equipment?: string | null
  old_tracking_mode?: string | null
}

export type ExerciseMergeEntry = {
  newId: string
  oldEquipment: string | null
  oldTrackingMode: string | null
}

export type ExerciseMergeMap = ReadonlyMap<string, ExerciseMergeEntry>

export function buildExerciseMergeMap(rows: ExerciseMergeRow[]): ExerciseMergeMap {
  return new Map(
    rows.map((row) => [
      row.old_id,
      {
        newId: row.new_id,
        oldEquipment: row.old_equipment ?? null,
        oldTrackingMode: row.old_tracking_mode ?? null,
      },
    ]),
  )
}

const MAX_MERGE_CHAIN = 16

/** Id racine après chaînes de fusion (A → B → C ⇒ C), garde anti-cycle. */
export function resolveMergeRoot(exerciseId: string, mergeMap: ExerciseMergeMap): string {
  let current = exerciseId
  const seen = new Set<string>([current])
  for (let hop = 0; hop < MAX_MERGE_CHAIN; hop += 1) {
    const next = mergeMap.get(current)?.newId
    if (!next || seen.has(next)) {
      break
    }
    seen.add(next)
    current = next
  }
  return current
}

function isUnsetEquipment(value: string | null | undefined) {
  return value == null || value === '' || value === 'other'
}

function isUnsetTracking(value: string | null | undefined) {
  return value == null || value === '' || value === 'auto'
}

/**
 * Équipement / suivi d'une ligne remappée : la valeur figée de l'ancien exercice
 * ne s'applique que si la ligne n'a rien de choisi (null / other / auto) ;
 * un choix de l'utilisateur n'est jamais écrasé.
 */
export function mergedLineValues(
  entry: ExerciseMergeEntry | undefined,
  current: { equipment?: string | null; trackingMode?: string | null },
): { equipment: string | null | undefined; trackingMode: string | null | undefined } {
  return {
    equipment:
      isUnsetEquipment(current.equipment) && entry?.oldEquipment
        ? entry.oldEquipment
        : current.equipment,
    trackingMode:
      isUnsetTracking(current.trackingMode) && entry?.oldTrackingMode
        ? entry.oldTrackingMode
        : current.trackingMode,
  }
}

type RemappableLine = {
  exerciseId: string
  exerciseName: string
  exerciseNameFr?: string | null
  muscleGroup?: string | null
  equipment?: string | null
  trackingMode?: string | null
}

function remapLine<T extends RemappableLine>(
  draft: T,
  catalogById: Map<string, Exercise>,
  mergeMap: ExerciseMergeMap,
): T {
  const exerciseId = resolveMergeRoot(draft.exerciseId, mergeMap)
  if (exerciseId === draft.exerciseId) {
    return draft
  }

  const values = mergedLineValues(mergeMap.get(draft.exerciseId), draft)
  const exercise = catalogById.get(exerciseId) ?? null
  if (!exercise) {
    return { ...draft, exerciseId, ...values }
  }

  return {
    ...draft,
    exerciseId,
    exerciseName: exercise.name,
    exerciseNameFr: exercise.name_fr ?? null,
    ...('muscleGroup' in draft ? { muscleGroup: exercise.muscle_group } : {}),
    equipment: values.equipment ?? defaultLineEquipment(exercise),
    trackingMode: values.trackingMode ?? null,
  }
}

export function remapActiveExerciseDraft(
  draft: ActiveExerciseDraft,
  catalogById: Map<string, Exercise>,
  mergeMap: ExerciseMergeMap,
): ActiveExerciseDraft {
  return remapLine(draft, catalogById, mergeMap)
}

export function remapTemplateExerciseDraft(
  draft: TemplateExerciseDraft,
  catalogById: Map<string, Exercise>,
  mergeMap: ExerciseMergeMap,
): TemplateExerciseDraft {
  return remapLine(draft, catalogById, mergeMap)
}

/** Brouillon de séance complet : lignes + lineup source (jamais de dialogue « mettre à jour le modèle ? »). */
export function remapActiveWorkoutDraft<
  D extends {
    exercises: ActiveExerciseDraft[]
    sourceTemplateExerciseLineup?: Array<{
      exerciseId: string
      exerciseName: string
      exerciseNameFr?: string | null
      equipment?: string | null
    }> | null
  },
>(draft: D, catalogById: Map<string, Exercise>, mergeMap: ExerciseMergeMap): D {
  const exercises = draft.exercises.map((entry) =>
    remapActiveExerciseDraft(entry, catalogById, mergeMap),
  )
  // Lineup : un équipement null reste null (sinon `sameTemplateLine` le comparerait → dialogue « mettre à jour le modèle ? »).
  const lineup = draft.sourceTemplateExerciseLineup?.map((entry) => {
    const remapped = remapLine(entry, catalogById, mergeMap)
    return remapped !== entry && entry.equipment == null
      ? { ...remapped, equipment: null }
      : remapped
  })
  const changed =
    exercises.some((entry, index) => entry !== draft.exercises[index]) ||
    Boolean(lineup?.some((entry, index) => entry !== draft.sourceTemplateExerciseLineup?.[index]))
  if (!changed) {
    return draft
  }
  return {
    ...draft,
    exercises,
    ...(lineup ? { sourceTemplateExerciseLineup: lineup } : {}),
  }
}

/**
 * Remap générique d'une charge JSON (file de synchro, brouillon d'import) :
 * `exercise_id` / `exerciseId` → racine, `exercise.id` aussi ; équipement / suivi
 * figés appliqués seulement aux clés présentes et non choisies.
 */
export function remapExerciseIdsDeep(value: unknown, mergeMap: ExerciseMergeMap): unknown {
  if (mergeMap.size === 0) {
    return value
  }
  if (Array.isArray(value)) {
    let changed = false
    const next = value.map((item) => {
      const mapped = remapExerciseIdsDeep(item, mergeMap)
      changed ||= mapped !== item
      return mapped
    })
    return changed ? next : value
  }
  if (value == null || typeof value !== 'object') {
    return value
  }

  const source = value as Record<string, unknown>
  let changed = false
  const next: Record<string, unknown> = {}
  for (const [key, nested] of Object.entries(source)) {
    const mapped =
      key === 'exercise' && nested && typeof nested === 'object' && !Array.isArray(nested)
        ? remapNestedExerciseRef(nested as Record<string, unknown>, mergeMap)
        : remapExerciseIdsDeep(nested, mergeMap)
    changed ||= mapped !== nested
    next[key] = mapped
  }

  for (const idKey of ['exercise_id', 'exerciseId'] as const) {
    const oldId = source[idKey]
    if (typeof oldId !== 'string') {
      continue
    }
    const root = resolveMergeRoot(oldId, mergeMap)
    if (root === oldId) {
      continue
    }
    changed = true
    next[idKey] = root
    const entry = mergeMap.get(oldId)
    if ('equipment' in source && isUnsetEquipment(source.equipment as string | null)) {
      next.equipment = entry?.oldEquipment ?? source.equipment
    }
    for (const trackingKey of ['tracking_mode', 'trackingMode'] as const) {
      if (trackingKey in source && isUnsetTracking(source[trackingKey] as string | null)) {
        next[trackingKey] = entry?.oldTrackingMode ?? source[trackingKey]
      }
    }
  }

  return changed ? next : value
}

function remapNestedExerciseRef(
  exercise: Record<string, unknown>,
  mergeMap: ExerciseMergeMap,
): unknown {
  const inner = remapExerciseIdsDeep(exercise, mergeMap) as Record<string, unknown>
  const id = inner.id
  if (typeof id !== 'string') {
    return inner
  }
  const root = resolveMergeRoot(id, mergeMap)
  return root === id ? inner : { ...inner, id: root }
}

/** Équipement encodé dans un ancien nom (« Squat (Dumbbell) », « Dumbbell Curl », « Squat haltère »). */
export function inferEquipmentFromLegacyName(name: string): string | null {
  const canonical = canonicalizeExerciseName(name)
  if (canonical.equipment) {
    return canonical.equipment
  }
  // Parenthèse non reconnue : ancien comportement, équipement libre.
  return /\(([^)]+)\)\s*$/.test(name) ? 'other' : null
}

/** Repli des équipements v2 vers la base actuelle (barre EZ → barre…). */
const V2_FALLBACK: Record<string, string> = {
  ez_bar: 'barbell',
  trap_bar: 'barbell',
  smith_machine: 'machine',
}

export function resolveHevyExerciseMatch(
  title: string,
  catalog: Exercise[],
): { exercise: Exercise; equipment: string } | null {
  const lowerTitle = title.toLowerCase().trim()
  const exactName = catalog.find(
    (item) =>
      item.name.toLowerCase() === lowerTitle || item.name_fr?.toLowerCase() === lowerTitle,
  )
  const movement = exactName
    ? { exercise: exactName, equipment: null }
    : findExistingMovement(title, catalog)
  if (!movement) {
    return null
  }

  const inferred = inferEquipmentFromLegacyName(title)
  const equipment = inferred ?? defaultLineEquipment(movement.exercise)
  return {
    exercise: movement.exercise,
    equipment: normalizeEquipmentChoice(movement.exercise, equipment),
  }
}

/** Équipement v2 absent des options → équivalent de la base actuelle. Les autres restent tels quels (une ligne peut porter tout équipement v1). */
export function toCurrentSchemaEquipment(
  equipment: string,
  options: readonly string[] = [],
): string {
  if (options.includes(equipment)) {
    return equipment
  }
  return V2_FALLBACK[equipment] ?? equipment
}

function normalizeEquipmentChoice(exercise: Exercise, equipment: string): string {
  return toCurrentSchemaEquipment(equipment, exercise.equipment_options ?? [])
}

let currentMergeMap: ExerciseMergeMap = new Map()

/** Map courante (posée par `useExerciseMergeRemap`) pour les flux hors React : file de synchro, démarrage prescrit, état de navigation. */
export function setCurrentExerciseMergeMap(map: ExerciseMergeMap) {
  currentMergeMap = map
}

export function getCurrentExerciseMergeMap(): ExerciseMergeMap {
  return currentMergeMap
}

/**
 * Le catalogue complet (~140 ko) ne sert au remap qu'à renommer les lignes d'un brouillon de
 * séance ou d'un modèle en cours d'édition, et à détecter un id inconnu dans le brouillon.
 * Sans eux, inutile de le télécharger à chaque ouverture de l'app (accueil, diète…).
 */
export function mergeRemapNeedsCatalog(input: {
  draftExerciseIds: string
  hasTemplateEditorDrafts: boolean
}): boolean {
  return input.draftExerciseIds.length > 0 || input.hasTemplateEditorDrafts
}

/** Remap prêt : une map non vide et, si le catalogue est requis, le catalogue chargé. */
export function canRunMergeRemap(input: {
  mergeMapSize: number
  needsCatalog: boolean
  catalogSize: number
}): boolean {
  if (input.mergeMapSize === 0) return false
  return !input.needsCatalog || input.catalogSize > 0
}
