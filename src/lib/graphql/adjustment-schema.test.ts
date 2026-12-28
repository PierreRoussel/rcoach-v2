import { parse } from 'graphql'
import { afterEach, describe, expect, it, vi } from 'vitest'

const request = vi.hoisted(() => vi.fn())
vi.mock('@/lib/graphql/request', () => ({ graphqlRequest: request }))

import { markAdjustmentSchemaAvailable, stripAdjustment } from '@/lib/graphql/adjustment-schema'
import { graphqlRequestWithLineEquipmentFallback } from '@/lib/graphql/line-equipment-request'
import * as operations from '@/lib/graphql/operations'

const FILTERED = {
  GET_LAST_EXERCISE_PERFORMANCE: operations.GET_LAST_EXERCISE_PERFORMANCE,
  GET_LAST_EXERCISE_PERFORMANCE_FOR_EQUIPMENT: operations.GET_LAST_EXERCISE_PERFORMANCE_FOR_EQUIPMENT,
  GET_LAST_TEMPLATE_WORKOUT: operations.GET_LAST_TEMPLATE_WORKOUT,
  GET_LAST_WORKOUT_FOR_TEMPLATE: operations.GET_LAST_WORKOUT_FOR_TEMPLATE,
}
const SELECTED = {
  LIST_MY_WORKOUTS: operations.LIST_MY_WORKOUTS,
  LIST_MY_WORKOUTS_STATS_PAGE: operations.LIST_MY_WORKOUTS_STATS_PAGE,
  LIST_MY_WORKOUTS_STATS_ALL_PAGE: operations.LIST_MY_WORKOUTS_STATS_ALL_PAGE,
  GET_WORKOUT_BY_ID: operations.GET_WORKOUT_BY_ID,
  EXPORT_MY_WORKOUTS: operations.EXPORT_MY_WORKOUTS,
}

afterEach(() => {
  markAdjustmentSchemaAvailable(true)
  request.mockReset()
})

describe('séances allégées dans les requêtes', () => {
  it.each(Object.entries(FILTERED))('%s ignore les séances allégées', (_name, query) => {
    expect(query).toContain('_not: { adjustment: {} }')
  })
  it.each(Object.entries({ ...FILTERED, ...SELECTED }))('%s reste valide sans la relation', (_name, query) => {
    expect(() => parse(query)).not.toThrow()
    expect(query).toContain('adjustment')
    const stripped = stripAdjustment(query)
    expect(stripped).not.toContain('adjustment')
    expect(() => parse(stripped)).not.toThrow()
  })
  it('relance sans le filtre si le serveur ne le connaît pas encore, puis s’en souvient', async () => {
    request.mockRejectedValueOnce(new Error("field 'adjustment' not found in type: 'workouts_bool_exp'"))
    request.mockResolvedValue({ workouts: [] })
    const nhost = {} as never
    await graphqlRequestWithLineEquipmentFallback(nhost, FILTERED.GET_LAST_TEMPLATE_WORKOUT)
    await graphqlRequestWithLineEquipmentFallback(nhost, FILTERED.GET_LAST_TEMPLATE_WORKOUT)
    expect(request.mock.calls.map(([, query]) => String(query).includes('adjustment'))).toEqual([true, false, false])
  })
})
