import type { NhostClient } from '@nhost/nhost-js'

import { graphqlRequest } from '@/lib/graphql/request'
import { publicGraphqlRequest } from '@/lib/graphql/public-request'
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

export function isLineEquipmentSchemaError(error: unknown): boolean {
  const message = getGraphqlErrorMessage(error)

  return LINE_EQUIPMENT_TYPES.some((typeName) =>
    message.includes(`field 'equipment' not found in type: '${typeName}'`),
  )
}

/**
 * Drop line-level `equipment` selections that sit immediately above a nested
 * `exercise { ... }` block. Catalog `exercise.equipment` stays intact.
 */
export function stripLineEquipmentSelection(query: string): string {
  return query.replace(/^([ \t]*)equipment\r?\n(?=[ \t]*exercise \{)/gm, '')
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
    if (key === 'equipment') {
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

async function requestWithFallback<T>(
  run: (query: string, variables?: Record<string, unknown>) => Promise<T>,
  query: string,
  variables?: Record<string, unknown>,
): Promise<T> {
  if (lineEquipmentAvailable === false) {
    return run(
      stripLineEquipmentSelection(query),
      stripLineEquipmentVariables(variables),
    )
  }

  try {
    const data = await run(query, variables)
    lineEquipmentAvailable = true
    return data
  } catch (error) {
    if (!isLineEquipmentSchemaError(error)) {
      throw error
    }

    lineEquipmentAvailable = false
    return run(
      stripLineEquipmentSelection(query),
      stripLineEquipmentVariables(variables),
    )
  }
}

export async function graphqlRequestWithLineEquipmentFallback<T>(
  nhost: NhostClient,
  query: string,
  variables?: Record<string, unknown>,
  options?: RequestInit,
): Promise<T> {
  return requestWithFallback(
    (nextQuery, nextVariables) =>
      graphqlRequest<T>(nhost, nextQuery, nextVariables, options),
    query,
    variables,
  )
}

export async function publicGraphqlRequestWithLineEquipmentFallback<T>(
  query: string,
  variables?: Record<string, unknown>,
): Promise<T> {
  return requestWithFallback(
    (nextQuery, nextVariables) =>
      publicGraphqlRequest<T>(nextQuery, nextVariables),
    query,
    variables,
  )
}
