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

let lineEquipmentAvailable: boolean | null = null

export function isLineEquipmentSchemaAvailable() {
  return lineEquipmentAvailable !== false
}

/** Test helper — resets the deploy-detection cache. */
export function resetLineEquipmentSchemaCache() {
  lineEquipmentAvailable = null
}

export function markLineEquipmentSchemaAvailable(available: boolean) {
  lineEquipmentAvailable = available
}

export function isLineEquipmentSchemaError(error: unknown): boolean {
  const message = getGraphqlErrorMessage(error)

  return LINE_EQUIPMENT_TYPES.some(
    (typeName) =>
      message.includes(`field 'equipment' not found in type: '${typeName}'`) ||
      message.includes(`field 'tracking_mode' not found in type: '${typeName}'`),
  )
}

/**
 * Drop line-level `equipment` / `tracking_mode` selections that sit immediately
 * above a nested `exercise { ... }` block. Catalog fields stay intact.
 */
export function stripLineEquipmentSelection(query: string): string {
  return query
    .replace(/^([ \t]*)equipment\r?\n(?=[ \t]*exercise \{)/gm, '')
    .replace(/^([ \t]*)tracking_mode\r?\n(?=[ \t]*exercise \{)/gm, '')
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
