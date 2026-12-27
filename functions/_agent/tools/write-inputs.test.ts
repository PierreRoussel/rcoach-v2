import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { runSetCalorieTarget } from './write-calorie.ts'
import { runFindOrCreateExercise } from './write-exercise.ts'
import { runCreateScheduledSession } from './write-schedule.ts'

const ctx = { userId: '11111111-1111-1111-1111-111111111111', scopes: [] }
let objects: unknown[]

beforeEach(() => {
  objects = []
  vi.stubEnv('NHOST_SUBDOMAIN', 'test')
  vi.stubEnv('NHOST_ADMIN_SECRET', 'admin-secret')
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const { variables } = JSON.parse(String(init.body)) as { variables: { object?: unknown } }
    if (variables.object) objects.push(variables.object)
    return Response.json({ data: { exercises: [] } })
  })
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

// Colonnes autorisées en insertion par les metadata Hasura du rôle user.
it('set_calorie_target n’envoie que les colonnes permises', async () => {
  await runSetCalorieTarget(ctx, { daily_calorie_target: 2200 })
  expect(objects).toEqual([{ daily_calorie_target: 2200 }])
})

it('find_or_create_exercise respecte les colonnes et contraintes de la table', async () => {
  await runFindOrCreateExercise(ctx, { name: 'Test', tracking_mode: 'reps_weight' })
  expect(objects).toEqual([
    {
      name: 'Test',
      name_fr: 'Test',
      muscle_group: null,
      equipment: null,
      tracking_mode: 'auto',
      is_public: false,
      content_status: 'partial',
    },
  ])
})

it('create_scheduled_session renseigne start_date (NOT NULL)', async () => {
  await runCreateScheduledSession(ctx, {
    title: 'Jambes',
    scheduled_date: '2027-06-01',
    dry_run: false,
  })
  expect(objects).toEqual([
    expect.objectContaining({ scheduled_date: '2027-06-01', start_date: '2027-06-01' }),
  ])
})
