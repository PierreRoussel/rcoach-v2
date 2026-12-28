import { isGraphqlMissingFieldError } from '@/lib/graphql/schema-errors'

/**
 * Relation `workouts.adjustment` (séance allégée). Tant que la migration
 * workout_adjustments n'est pas déployée, les lectures retirent le filtre et la sélection.
 */
let adjustmentAvailable = true

export const isAdjustmentSchemaAvailable = () => adjustmentAvailable
export function markAdjustmentSchemaAvailable(available: boolean) {
  adjustmentAvailable = available
}

export const isAdjustmentSchemaError = (error: unknown) => isGraphqlMissingFieldError(error, 'adjustment')

export function stripAdjustment(query: string): string {
  return query
    .replace(/,?\s*_not: \{ adjustment: \{\} \}/g, '')
    .replace(/^[ \t]*adjustment \{\s*level\s*\}\r?\n/gm, '')
}
