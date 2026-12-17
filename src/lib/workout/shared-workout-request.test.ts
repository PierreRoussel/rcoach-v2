import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/graphql/public-request', () => ({ publicGraphqlRequest: vi.fn() }))
vi.mock('@/lib/graphql/line-equipment-request', () => ({
  publicGraphqlRequestWithLineEquipmentFallback: vi.fn(),
}))

import {
  GET_SHARED_WORKOUT,
  GET_SHARED_WORKOUT_BY_TOKEN,
  GET_SHARED_WORKOUT_STORY_EXTRAS,
} from '@/lib/graphql/operations'
import { publicGraphqlRequestWithLineEquipmentFallback } from '@/lib/graphql/line-equipment-request'
import { publicGraphqlRequest } from '@/lib/graphql/public-request'
import {
  fetchSharedWorkout,
  fetchSharedWorkoutExtrasRow,
} from '@/lib/workout/shared-workout-request'

const request = vi.mocked(publicGraphqlRequest)
const legacyRequest = vi.mocked(publicGraphqlRequestWithLineEquipmentFallback)
const TOKEN = '00000000-0000-4000-8000-0000000000aa'
const MISSING = new Error("field 'get_shared_workout' not found in type: 'query_root'")

const payload = {
  id: 'w1',
  title: 'Push',
  started_at: '2026-03-02T18:00:00+00:00',
  ended_at: null,
  notes: null,
  share_token: TOKEN,
  user: { display_name: 'Alex' },
  workout_exercises: [{ id: 'we1', sort_order: 0, sets: [{ set_index: 0, completed_at: null }] }],
  heart_rate: { per_minute: [120], zone_minutes: [0, 1, 0, 0, 0], avg_bpm: 120, max_bpm: 130 },
}

beforeEach(() => {
  request.mockReset()
  legacyRequest.mockReset()
})

describe('fetchSharedWorkout', () => {
  it('lit la séance par son jeton via la fonction dédiée', async () => {
    request.mockResolvedValueOnce({ get_shared_workout: { value: payload } })
    const workout = await fetchSharedWorkout(TOKEN)
    expect(request).toHaveBeenCalledWith(GET_SHARED_WORKOUT, { token: TOKEN })
    expect(workout?.title).toBe('Push')
    expect(legacyRequest).not.toHaveBeenCalled()
  })

  it('jeton inconnu : null', async () => {
    request.mockResolvedValueOnce({ get_shared_workout: { value: null } })
    expect(await fetchSharedWorkout(TOKEN)).toBeNull()
  })

  it('fonction pas encore déployée : repli sur l’ancienne requête', async () => {
    request.mockRejectedValueOnce(MISSING)
    legacyRequest.mockResolvedValueOnce({ workouts: [payload] })
    expect((await fetchSharedWorkout(TOKEN))?.id).toBe('w1')
    expect(legacyRequest).toHaveBeenCalledWith(GET_SHARED_WORKOUT_BY_TOKEN, { token: TOKEN })
  })

  it('propage les autres erreurs', async () => {
    request.mockRejectedValueOnce(new Error('Erreur GraphQL.'))
    await expect(fetchSharedWorkout(TOKEN)).rejects.toThrow('Erreur GraphQL.')
  })
})

describe('fetchSharedWorkoutExtrasRow', () => {
  it('extrait horodatages et FC de la même réponse', async () => {
    request.mockResolvedValueOnce({ get_shared_workout: [{ value: payload }] })
    const row = await fetchSharedWorkoutExtrasRow(TOKEN)
    expect(row?.heart_rate?.avg_bpm).toBe(120)
    expect(row?.workout_exercises[0]?.sets[0]?.set_index).toBe(0)
  })

  it('repli sur l’ancienne requête des extras', async () => {
    request.mockRejectedValueOnce(MISSING).mockResolvedValueOnce({
      workouts: [{ id: 'w1', workout_exercises: [], heart_rate: null }],
    })
    expect((await fetchSharedWorkoutExtrasRow(TOKEN))?.id).toBe('w1')
    expect(request.mock.calls[1]?.[0]).toBe(GET_SHARED_WORKOUT_STORY_EXTRAS)
  })
})
