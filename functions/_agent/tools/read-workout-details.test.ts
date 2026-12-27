import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { runGetWorkoutDetails } from './read-workout-details.ts'
import { getTool } from './registry.ts'

const ctx = { userId: '11111111-1111-1111-1111-111111111111', scopes: [] }
const WORKOUT_ID = '22222222-2222-2222-2222-222222222222'
let wheres: unknown[]
let workouts: unknown[]

beforeEach(() => {
  wheres = []
  workouts = [
    {
      id: WORKOUT_ID,
      title: 'Upper',
      workout_exercises: [
        {
          equipment: 'barbell',
          exercise: { id: 'ex', name: 'Bench press', name_fr: 'Développé couché', muscle_group: 'chest' },
          sets: [{ set_index: 0, weight_kg: 80, reps: 8, rpe: 8.5 }],
        },
      ],
    },
  ]
  vi.stubEnv('NHOST_SUBDOMAIN', 'test')
  vi.stubEnv('NHOST_ADMIN_SECRET', 'admin-secret')
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    wheres.push((JSON.parse(String(init.body)) as { variables: { where: unknown } }).variables.where)
    return Response.json({ data: { workouts } })
  })
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('renvoie les séries avec leur RPE, limitées aux séances du compte', async () => {
  expect(await runGetWorkoutDetails(ctx, { workout_id: WORKOUT_ID })).toMatchObject({
    workout: {
      title: 'Upper',
      exercises: [{ name: 'Développé couché', sets: [{ weight_kg: 80, reps: 8, rpe: 8.5 }] }],
    },
  })
  expect(wheres[0]).toMatchObject({ user_id: { _eq: ctx.userId }, id: { _eq: WORKOUT_ID } })
})

it('sans identifiant, prend la dernière séance terminée du compte', async () => {
  await runGetWorkoutDetails(ctx, {})
  expect(wheres[0]).toEqual({ user_id: { _eq: ctx.userId }, ended_at: { _is_null: false } })
})

it('refuse un identifiant invalide et signale une séance introuvable', async () => {
  await expect(runGetWorkoutDetails(ctx, { workout_id: 'x' })).rejects.toThrow('invalide')
  expect(wheres).toHaveLength(0)
  workouts = []
  await expect(runGetWorkoutDetails(ctx, { workout_id: WORKOUT_ID })).rejects.toThrow('introuvable')
})

it('demande seulement le droit de lire les séances', () => {
  expect(getTool('get_workout_details')?.requiredScopes).toEqual(['read:workouts'])
})
