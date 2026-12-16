/**
 * Format intermédiaire de l'import de séance (photo, texte, Excel).
 * Décrit ce qui est écrit dans la source, sans UUID : le mapping vers le
 * catalogue est fait ensuite par resolve-exercises.ts.
 *
 * Partagé avec la fonction Nhost `session-import` : ce fichier ne doit
 * importer que `zod`.
 */
import { z } from 'zod'

export const IMPORT_MAX_EXERCISES = 40
export const IMPORT_MAX_SETS_PER_EXERCISE = 20
export const IMPORT_MAX_TEXT_LENGTH = 8000
export const IMPORT_MAX_IMAGES = 4
export const IMPORT_MAX_FILE_BYTES = 2 * 1024 * 1024

export const IMPORT_EQUIPMENTS = [
  'barbell',
  'dumbbell',
  'cable',
  'machine',
  'bodyweight',
  'kettlebell',
  'band',
  'other',
  // Renvoyés par la fonction seulement si `supports_equipment_v2`.
  'ez_bar',
  'smith_machine',
  'trap_bar',
] as const

export const confidenceSchema = z.enum(['high', 'medium', 'low'])
export type Confidence = z.infer<typeof confidenceSchema>

const tempoSchema = z
  .string()
  .regex(/^[0-9X]{4}$/)
  .nullable()

export const importedSetSchema = z.object({
  set_type: z.enum(['normal', 'warmup', 'failure']).default('normal'),
  reps: z.number().int().min(0).max(999).nullable(),
  reps_max: z.number().int().min(1).max(999).nullable().default(null),
  is_amrap: z.boolean().default(false),
  weight_kg: z.number().min(0).max(1000).nullable(),
  weight_unit_source: z.enum(['kg', 'lb']).nullable().default(null),
  target_percent_1rm: z.number().min(20).max(110).nullable().default(null),
  duration_seconds: z.number().int().min(1).max(36000).nullable().default(null),
  distance_m: z.number().int().min(1).max(100000).nullable().default(null),
  rest_seconds: z.number().int().min(0).max(900).nullable().default(null),
  target_rpe: z.number().min(1).max(10).nullable().default(null),
  tempo: tempoSchema.default(null),
  /** Valeur recopiée d'une série précédente (ex. « 4x8 » avec 3 charges). */
  copied: z.boolean().default(false),
})
export type ImportedSet = z.infer<typeof importedSetSchema>

export const importedExerciseSchema = z.object({
  raw_name: z.string().min(1).max(200),
  normalized_name_en: z.string().max(200).default(''),
  equipment_hint: z.enum(IMPORT_EQUIPMENTS).nullable().default(null),
  unilateral: z.boolean().default(false),
  notes: z.string().max(500).nullable().default(null),
  rest_seconds: z.number().int().min(0).max(900).nullable().default(null),
  sets: z.array(importedSetSchema).max(IMPORT_MAX_SETS_PER_EXERCISE),
  confidence: z
    .object({ name: confidenceSchema, values: confidenceSchema })
    .default({ name: 'high', values: 'high' }),
  source_ref: z.string().max(500).default(''),
})
export type ImportedExercise = z.infer<typeof importedExerciseSchema>

export const importedBlockSchema = z.object({
  /** single = exercise seul, superset = exercices enchaînés. */
  kind: z.enum(['single', 'superset']).default('single'),
  exercises: z.array(importedExerciseSchema).min(1),
})
export type ImportedBlock = z.infer<typeof importedBlockSchema>

export const importedSessionSchema = z.object({
  title: z.string().max(120).nullable().default(null),
  program_title: z.string().max(120).nullable().default(null),
  session_mode: z.enum(['circuit', 'emom']).default('circuit'),
  emom_interval_seconds: z.number().int().min(1).max(600).nullable().default(null),
  emom_total_minutes: z.number().int().min(1).max(180).nullable().default(null),
  global_rest_seconds: z.number().int().min(0).max(900).nullable().default(null),
  blocks: z.array(importedBlockSchema),
  unparsed_lines: z.array(z.string().max(500)).default([]),
  language: z.enum(['fr', 'en', 'other']).default('fr'),
})
export type ImportedSession = z.infer<typeof importedSessionSchema>

/** Réponse quand la source contient plusieurs séances (S1/S2, Jour A/B...). */
export const importedSessionListSchema = z.object({
  sessions: z.array(importedSessionSchema).max(10),
})

export type ImportSource = 'image' | 'text' | 'table'

export function countImportedExercises(session: ImportedSession) {
  return session.blocks.reduce((total, block) => total + block.exercises.length, 0)
}

export function countImportedSets(session: ImportedSession) {
  return session.blocks.reduce(
    (total, block) =>
      total + block.exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0),
    0,
  )
}

export class ImportBoundsError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ImportBoundsError'
  }
}

/** Refuse explicitement plutôt que tronquer (spec : pas de troncature silencieuse). */
export function assertImportBounds(session: ImportedSession) {
  const exerciseCount = countImportedExercises(session)
  if (exerciseCount > IMPORT_MAX_EXERCISES) {
    throw new ImportBoundsError(
      `La séance contient ${exerciseCount} exercices : ${IMPORT_MAX_EXERCISES} au maximum.`,
    )
  }

  for (const block of session.blocks) {
    for (const exercise of block.exercises) {
      if (exercise.sets.length > IMPORT_MAX_SETS_PER_EXERCISE) {
        throw new ImportBoundsError(
          `« ${exercise.raw_name} » a ${exercise.sets.length} séries : ${IMPORT_MAX_SETS_PER_EXERCISE} au maximum.`,
        )
      }
    }
  }
}

/** Parse strict + bornes. Lève une ZodError ou ImportBoundsError. */
export function parseImportedSession(value: unknown): ImportedSession {
  const session = importedSessionSchema.parse(value)
  assertImportBounds(session)
  return session
}
