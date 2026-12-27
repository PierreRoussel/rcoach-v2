import type { NhostClient } from '@nhost/nhost-js'

import { graphqlRequest } from '@/lib/graphql/request'
import { isGraphqlMissingFieldError } from '@/lib/graphql/schema-errors'

/** Lecture avec `planned_loads` ; colonne pas encore déployée : même requête sans elle. */
export async function graphqlRequestWithPlannedLoads<T>(
  nhost: NhostClient,
  query: string,
  variables?: Record<string, unknown>,
): Promise<T> {
  try {
    return await graphqlRequest<T>(nhost, query, variables)
  } catch (error) {
    if (!isGraphqlMissingFieldError(error, 'planned_loads')) throw error
    return graphqlRequest<T>(nhost, query.replace(/^\s*planned_loads\s*$/gm, ''), variables)
  }
}
