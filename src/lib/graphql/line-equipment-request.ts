import type { NhostClient } from '@nhost/nhost-js'

import {
  isLineEquipmentSchemaAvailable,
  isLineEquipmentSchemaError,
  markLineEquipmentSchemaAvailable,
  stripLineEquipmentSelection,
  stripLineEquipmentVariables,
} from '@/lib/graphql/line-equipment-schema'
import { publicGraphqlRequest } from '@/lib/graphql/public-request'
import { graphqlRequest } from '@/lib/graphql/request'

export {
  isLineEquipmentSchemaAvailable,
  isLineEquipmentSchemaError,
  resetLineEquipmentSchemaCache,
  stripLineEquipmentSelection,
  stripLineEquipmentVariables,
} from '@/lib/graphql/line-equipment-schema'

async function requestWithFallback<T>(
  run: (query: string, variables?: Record<string, unknown>) => Promise<T>,
  query: string,
  variables?: Record<string, unknown>,
): Promise<T> {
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
