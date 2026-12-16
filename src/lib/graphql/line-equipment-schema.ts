import { createSchemaFlag } from '@/lib/graphql/schema-fallback-reprobe'
import { getGraphqlErrorMessage } from '@/lib/graphql/schema-errors'

const LINE_EQUIPMENT_TYPES = [
  'workout_template_exercises',
  'workout_exercises',
  'program_exercises',
  'workout_template_exercises_insert_input',
  'workout_exercises_insert_input',
  'program_exercises_insert_input',
  'workout_template_exercises_set_input',
  'workout_exercises_set_input',
  'program_exercises_set_input',
] as const

const lineEquipmentFlag = createSchemaFlag()

export function isLineEquipmentSchemaAvailable() {
  return lineEquipmentFlag.isAvailable()
}

/** Test helper — resets the deploy-detection cache. */
export function resetLineEquipmentSchemaCache() {
  lineEquipmentFlag.reset()
}

export function markLineEquipmentSchemaAvailable(available: boolean) {
  lineEquipmentFlag.mark(available)
}

/** Erreur nommant `equipment` sur une ligne : seul cas où l'on retire `equipment`. */
export function isLineEquipmentSchemaError(error: unknown): boolean {
  const message = getGraphqlErrorMessage(error)

  return LINE_EQUIPMENT_TYPES.some((typeName) =>
    message.includes(`field 'equipment' not found in type: '${typeName}'`),
  )
}

/** Seul `tracking_mode` manque : on ne retire que lui (`equipment` est NOT NULL sur les séances). */
export function isLineTrackingModeSchemaError(error: unknown): boolean {
  const message = getGraphqlErrorMessage(error)

  return LINE_EQUIPMENT_TYPES.some((typeName) =>
    message.includes(`field 'tracking_mode' not found in type: '${typeName}'`),
  )
}

const lineTrackingModeFlag = createSchemaFlag()

export function isLineTrackingModeSchemaAvailable() {
  return lineTrackingModeFlag.isAvailable()
}

export function markLineTrackingModeSchemaAvailable(available: boolean) {
  lineTrackingModeFlag.mark(available)
}

/** Test helper. */
export function resetLineTrackingModeSchemaCache() {
  lineTrackingModeFlag.reset()
}

export function stripLineTrackingModeSelection(query: string): string {
  return query.replace(
    /^[ \t]*tracking_mode\r?\n(?=(?:[ \t]*equipment\r?\n)?[ \t]*exercise \{)/gm,
    '',
  )
}

function stripTrackingModeKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stripTrackingModeKeys)
  }
  if (value == null || typeof value !== 'object') {
    return value
  }
  const next: Record<string, unknown> = {}
  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    if (key !== 'tracking_mode') {
      next[key] = stripTrackingModeKeys(nested)
    }
  }
  return next
}

export function stripLineTrackingModeVariables(
  variables?: Record<string, unknown>,
): Record<string, unknown> | undefined {
  return variables ? (stripTrackingModeKeys(variables) as Record<string, unknown>) : variables
}

/**
 * Drop line-level `equipment` / `tracking_mode` selections that sit immediately
 * above a nested `exercise { ... }` block, whatever their order. Catalog fields stay intact.
 */
export function stripLineEquipmentSelection(query: string): string {
  return query.replace(
    /^(?:[ \t]*(?:equipment|tracking_mode)\r?\n)+(?=[ \t]*exercise \{)/gm,
    '',
  )
}

function stripEquipmentKeysFromValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stripEquipmentKeysFromValue)
  }

  if (value == null || typeof value !== 'object') {
    return value
  }

  const next: Record<string, unknown> = {}
  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    if (key === 'equipment' || key === 'tracking_mode') {
      continue
    }
    next[key] = stripEquipmentKeysFromValue(nested)
  }
  return next
}

export function stripLineEquipmentVariables(
  variables?: Record<string, unknown>,
): Record<string, unknown> | undefined {
  if (!variables) {
    return variables
  }

  return stripEquipmentKeysFromValue(variables) as Record<string, unknown>
}
