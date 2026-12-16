import type { NhostClient } from '@nhost/nhost-js'

import { graphqlRequest } from '@/lib/graphql/request'
import { createSchemaFlag } from '@/lib/graphql/schema-fallback-reprobe'
import { getGraphqlErrorMessage } from '@/lib/graphql/schema-errors'

/**
 * `coach_prescription_exercises.equipment|tracking_mode` n'existent qu'après la
 * migration de dédoublonnage. Repli dédié, drapeau propre : jamais le drapeau
 * global `lineEquipmentAvailable` (sinon un échec prescription retirerait
 * `equipment` des inserts de séance).
 */
const PRESCRIPTION_LINE_TYPES = [
  'coach_prescription_exercises',
  'coach_prescription_exercises_insert_input',
  'coach_prescription_exercises_set_input',
] as const

const prescriptionLineFlag = createSchemaFlag()

export function isPrescriptionLineSchemaAvailable() {
  return prescriptionLineFlag.isAvailable()
}

export function markPrescriptionLineSchemaAvailable(available: boolean) {
  prescriptionLineFlag.mark(available)
}

/** Test helper. */
export function resetPrescriptionLineSchemaCache() {
  prescriptionLineFlag.reset()
}

export function isPrescriptionLineSchemaError(error: unknown): boolean {
  const message = getGraphqlErrorMessage(error)
  return PRESCRIPTION_LINE_TYPES.some(
    (typeName) =>
      message.includes(`field 'equipment' not found in type: '${typeName}'`) ||
      message.includes(`field 'tracking_mode' not found in type: '${typeName}'`),
  )
}

/** Retire `equipment` / `tracking_mode` posés juste au-dessus du bloc `exercise {` d'une ligne. */
export function stripPrescriptionLineSelection(query: string): string {
  return query.replace(
    /^(?:[ \t]*(?:equipment|tracking_mode)\r?\n)+(?=[ \t]*exercise \{)/gm,
    '',
  )
}

function stripLineKeys(value: unknown, insidePrescriptionLines: boolean): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => stripLineKeys(item, insidePrescriptionLines))
  }
  if (value == null || typeof value !== 'object') {
    return value
  }
  const next: Record<string, unknown> = {}
  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    if (insidePrescriptionLines && (key === 'equipment' || key === 'tracking_mode')) {
      continue
    }
    // Les séries imbriquées n'ont pas ces clés ; on arrête la portée aux lignes.
    const nextInside =
      key === 'coach_prescription_exercises'
        ? true
        : key === 'coach_prescription_sets'
          ? false
          : insidePrescriptionLines
    next[key] = stripLineKeys(nested, nextInside)
  }
  return next
}

/** Variables : retire les clés des lignes de prescription seulement (`$changes` compris). */
export function stripPrescriptionLineVariables(
  variables?: Record<string, unknown>,
  options?: { changesArePrescriptionLine?: boolean },
): Record<string, unknown> | undefined {
  if (!variables) {
    return variables
  }
  const stripped = stripLineKeys(variables, false) as Record<string, unknown>
  if (options?.changesArePrescriptionLine && stripped.changes) {
    stripped.changes = stripLineKeys(stripped.changes, true)
  }
  return stripped
}

export async function requestWithPrescriptionLineFallback<T>(
  run: (query: string, variables?: Record<string, unknown>) => Promise<T>,
  query: string,
  variables?: Record<string, unknown>,
  options?: { changesArePrescriptionLine?: boolean },
): Promise<T> {
  const fallback = () =>
    run(
      stripPrescriptionLineSelection(query),
      stripPrescriptionLineVariables(variables, options),
    )

  if (!isPrescriptionLineSchemaAvailable()) {
    return fallback()
  }

  try {
    const data = await run(query, variables)
    markPrescriptionLineSchemaAvailable(true)
    return data
  } catch (error) {
    if (!isPrescriptionLineSchemaError(error)) {
      throw error
    }
    markPrescriptionLineSchemaAvailable(false)
    return fallback()
  }
}

export function graphqlRequestWithPrescriptionLineFallback<T>(
  nhost: NhostClient,
  query: string,
  variables?: Record<string, unknown>,
  options?: { changesArePrescriptionLine?: boolean },
): Promise<T> {
  return requestWithPrescriptionLineFallback(
    (nextQuery, nextVariables) => graphqlRequest<T>(nhost, nextQuery, nextVariables),
    query,
    variables,
    options,
  )
}
