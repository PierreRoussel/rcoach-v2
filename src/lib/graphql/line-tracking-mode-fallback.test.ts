import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/graphql/request', () => ({ graphqlRequest: vi.fn() }))

import { graphqlRequestWithLineEquipmentFallback } from '@/lib/graphql/line-equipment-request'
import {
  isLineEquipmentSchemaAvailable,
  resetLineEquipmentSchemaCache,
  resetLineTrackingModeSchemaCache,
} from '@/lib/graphql/line-equipment-schema'
import { graphqlRequest } from '@/lib/graphql/request'

const request = vi.mocked(graphqlRequest)

beforeEach(() => {
  request.mockReset()
  resetLineEquipmentSchemaCache()
  resetLineTrackingModeSchemaCache()
})

describe('repli tracking_mode seul', () => {
  it('retire tracking_mode mais garde equipment dans les inserts de séance', async () => {
    request
      .mockRejectedValueOnce(
        new Error("field 'tracking_mode' not found in type: 'workout_exercises_insert_input'"),
      )
      .mockResolvedValueOnce({ ok: true })

    await graphqlRequestWithLineEquipmentFallback({} as never, 'mutation M { x }', {
      object: {
        workout_exercises: {
          data: [{ exercise_id: 'a', equipment: 'dumbbell', tracking_mode: 'auto' }],
        },
      },
    })

    expect(request.mock.calls[1]![2]).toEqual({
      object: { workout_exercises: { data: [{ exercise_id: 'a', equipment: 'dumbbell' }] } },
    })
    expect(isLineEquipmentSchemaAvailable()).toBe(true)
  })
})
