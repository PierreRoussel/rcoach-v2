import type { NhostClient } from '@nhost/nhost-js'

import {
  isAdjustmentSchemaAvailable,
  isAdjustmentSchemaError,
  markAdjustmentSchemaAvailable,
  stripAdjustment,
} from '@/lib/graphql/adjustment-schema'
import {
  isLineEquipmentSchemaAvailable,
  isLineEquipmentSchemaError,
  isLineTrackingModeSchemaAvailable,
  isLineTrackingModeSchemaError,
  markLineEquipmentSchemaAvailable,
  markLineTrackingModeSchemaAvailable,
  stripLineTrackingModeSelection,
  stripLineTrackingModeVariables,
  stripLineEquipmentSelection,
  stripLineEquipmentVariables,
} from '@/lib/graphql/line-equipment-schema'
import {
  isPrescriptionFieldsSchemaAvailable,
  isPrescriptionFieldsSchemaError,
  markPrescriptionFieldsSchemaAvailable,
  stripPrescriptionFieldsSelection,
} from '@/lib/graphql/prescription-fields-schema'
import { publicGraphqlRequest } from '@/lib/graphql/public-request'
import { graphqlRequest } from '@/lib/graphql/request'

export {
  isLineEquipmentSchemaAvailable,
  isLineEquipmentSchemaError,
  resetLineEquipmentSchemaCache,
  stripLineEquipmentSelection,
  stripLineEquipmentVariables,
} from '@/lib/graphql/line-equipment-schema'

/** Filtre et marqueur « séance allégée » retirés si la relation n'est pas déployée. */
export async function requestWithAdjustmentFallback<T>(
  run: (query: string, variables?: Record<string, unknown>) => Promise<T>,
  query: string,
  variables?: Record<string, unknown>,
): Promise<T> {
  if (!isAdjustmentSchemaAvailable()) return run(stripAdjustment(query), variables)
  try {
    return await run(query, variables)
  } catch (error) {
    const stripped = stripAdjustment(query)
    if (!isAdjustmentSchemaError(error) || stripped === query) throw error
    markAdjustmentSchemaAvailable(false)
    return run(stripped, variables)
  }
}

async function requestWithPrescriptionFallback<T>(
  run: (query: string, variables?: Record<string, unknown>) => Promise<T>,
  query: string,
  variables?: Record<string, unknown>,
): Promise<T> {
  if (!isPrescriptionFieldsSchemaAvailable()) {
    return run(stripPrescriptionFieldsSelection(query), variables)
  }

  try {
    return await run(query, variables)
  } catch (error) {
    if (!isPrescriptionFieldsSchemaError(error)) {
      throw error
    }

    markPrescriptionFieldsSchemaAvailable(false)
    return run(stripPrescriptionFieldsSelection(query), variables)
  }
}

/** `tracking_mode` seul manquant : on le retire sans toucher `equipment`. */
async function requestWithTrackingModeFallback<T>(
  run: (query: string, variables?: Record<string, unknown>) => Promise<T>,
  query: string,
  variables?: Record<string, unknown>,
): Promise<T> {
  const stripped = () =>
    run(stripLineTrackingModeSelection(query), stripLineTrackingModeVariables(variables))
  if (!isLineTrackingModeSchemaAvailable()) {
    return stripped()
  }
  try {
    return await run(query, variables)
  } catch (error) {
    if (!isLineTrackingModeSchemaError(error) || isLineEquipmentSchemaError(error)) {
      throw error
    }
    markLineTrackingModeSchemaAvailable(false)
    return stripped()
  }
}

async function requestWithFallback<T>(
  rawRun: (query: string, variables?: Record<string, unknown>) => Promise<T>,
  query: string,
  variables?: Record<string, unknown>,
): Promise<T> {
  const prescriptionRun = (nextQuery: string, nextVariables?: Record<string, unknown>) =>
    requestWithPrescriptionFallback(
      (rawQuery, rawVariables) => requestWithAdjustmentFallback(rawRun, rawQuery, rawVariables),
      nextQuery,
      nextVariables,
    )
  const run = (nextQuery: string, nextVariables?: Record<string, unknown>) =>
    requestWithTrackingModeFallback(prescriptionRun, nextQuery, nextVariables)

  if (!isLineEquipmentSchemaAvailable()) {
    return run(
      stripLineEquipmentSelection(query),
      stripLineEquipmentVariables(variables),
    )
  }

  try {
    const data = await run(query, variables)
    markLineEquipmentSchemaAvailable(true)
    return data
  } catch (error) {
    if (!isLineEquipmentSchemaError(error)) {
      throw error
    }

    markLineEquipmentSchemaAvailable(false)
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
