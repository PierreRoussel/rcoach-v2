import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { runListPlannedSessions, runSetPlannedLoads } from './planned-loads.ts'
import { getTool } from './registry.ts'

const ctx = { userId: '11111111-1111-1111-1111-111111111111', scopes: [] }
const SCHEDULED_ID = '22222222-2222-2222-2222-222222222222'
const PROGRAM_SESSION_ID = '33333333-3333-3333-3333-333333333333'

const template = {
  id: 'tpl',
  name: 'Push',
  session_mode: 'circuit',
  workout_template_exercises: [
    {
      exercise_id: 'bench',
      exercise: { id: 'bench', name: 'Bench press', name_fr: 'Développé couché' },
      workout_template_sets: [1, 2, 3].map(() => ({
        set_type: 'normal', weight_kg: 70, reps: 10, duration_seconds: null, rest_seconds: 120, target_rpe: null,
      })),
    },
  ],
}
const scheduled = {
  id: SCHEDULED_ID, title: 'Push', workout_template_id: 'tpl', workout_template_id_b: null,
  recurrence_type: 'weekly', weekdays: [5], scheduled_date: null, time_local: null,
  start_date: '2027-01-01', end_date: null, is_active: true, planned_loads: {},
  workout_template: template, workout_template_b: null,
}
const programSession = {
  id: PROGRAM_SESSION_ID, week_index: 1, day_of_week: 4,
  template_snapshot: {
    version: 1, templateId: 'tpl', name: 'Push', sessionMode: 'circuit',
    exercises: [{ exerciseId: 'bench', exerciseName: 'Bench press', equipment: 'barbell', sets: [{ setType: 'normal', weightKg: 70, reps: 10, restSeconds: 120, durationSeconds: null, targetRpe: null }] }],
  },
  program: { name: 'Bloc force', coach_id: ctx.userId, start_date: '2027-01-01', athlete: { display_name: 'Léa' } },
}
const FIVE_BY_EIGHT = [{ position: 0, sets: Array.from({ length: 5 }, () => ({ reps: 8, weight_kg: 60 })) }]

type Call = { query: string; variables: Record<string, unknown> }
let calls: Call[]
let data: Record<string, unknown>
const writes = () => calls.filter((call) => call.query.trimStart().startsWith('mutation'))

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-28T12:00:00Z'), toFake: ['Date'] })
  calls = []
  data = {
    scheduled_sessions: [scheduled],
    program_sessions: [programSession],
    workouts: [],
    update_scheduled_sessions_by_pk: { id: SCHEDULED_ID },
    update_program_sessions_by_pk: { id: PROGRAM_SESSION_ID },
  }
  vi.stubEnv('NHOST_SUBDOMAIN', 'test')
  vi.stubEnv('NHOST_ADMIN_SECRET', 'admin-secret')
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    calls.push(JSON.parse(String(init.body)) as Call)
    return Response.json({ data })
  })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('liste le planning et les programmes coach avec leurs charges', async () => {
  const result = (await runListPlannedSessions(ctx, { from: '2027-01-08', to: '2027-01-08' })) as {
    sessions: Array<Record<string, unknown>>
  }
  expect(result.sessions).toHaveLength(2)
  expect(result.sessions[0]).toMatchObject({
    scheduled_session_id: SCHEDULED_ID, date: '2027-01-08', adjusted: false, editable: true,
    exercises: [{ position: 0, name: 'Développé couché', sets: [{ reps: 10, weight_kg: 70 }, {}, {}] }],
  })
  expect(result.sessions[1]).toMatchObject({
    program_session_id: PROGRAM_SESSION_ID, athlete: 'Léa', editable: true,
  })
})

it('5×8 à 60 kg le 8 janvier : écrit cette date seulement, après une preview sans écriture', async () => {
  const args = { scheduled_session_id: SCHEDULED_ID, date: '2027-01-08', exercises: FIVE_BY_EIGHT }
  expect(await runSetPlannedLoads(ctx, args)).toMatchObject({ persisted: false })
  expect(writes()).toHaveLength(0)

  expect(await runSetPlannedLoads(ctx, { ...args, dry_run: false })).toMatchObject({ persisted: true })
  const loads = writes()[0]!.variables.loads as Record<string, { templateId: string; exercises: Array<{ sets: unknown[] }> }>
  expect(Object.keys(loads)).toEqual(['2027-01-08'])
  expect(loads['2027-01-08']!.templateId).toBe('tpl')
  expect(loads['2027-01-08']!.exercises[0]!.sets).toHaveLength(5)
  // Repos non cité : celui du modèle est conservé.
  expect(loads['2027-01-08']!.exercises[0]!.sets[4]).toMatchObject({ reps: 8, weightKg: 60, restSeconds: 120 })
})

it('reset efface la date', async () => {
  await runSetPlannedLoads(ctx, { scheduled_session_id: SCHEDULED_ID, date: '2027-01-08', reset: true, dry_run: false })
  expect(writes()[0]!.query).toContain('_delete_key')
  expect(writes()[0]!.variables.date).toBe('2027-01-08')
})

it('refuse une date sans séance, passée, mal formée ou une position inconnue', async () => {
  const call = (extra: Record<string, unknown>) =>
    runSetPlannedLoads(ctx, { scheduled_session_id: SCHEDULED_ID, date: '2027-01-08', exercises: FIVE_BY_EIGHT, dry_run: false, ...extra })
  await expect(call({ date: '2027-01-09' })).rejects.toThrow('Aucune séance prévue')
  await expect(call({ date: '2027-02-31' })).rejects.toThrow('YYYY-MM-DD')
  await expect(call({ exercises: [{ position: 4, sets: [{ reps: 8 }] }] })).rejects.toThrow('Position')
  await expect(call({ program_session_id: PROGRAM_SESSION_ID })).rejects.toThrow('un seul')
  vi.setSystemTime(new Date('2027-01-20T12:00:00Z'))
  await expect(call({})).rejects.toThrow('déjà passée')
  expect(writes()).toHaveLength(0)
})

it('programme coach : adapte la copie de la séance, limité au coach', async () => {
  const args = { program_session_id: PROGRAM_SESSION_ID, exercises: FIVE_BY_EIGHT, dry_run: false }
  expect(await runSetPlannedLoads(ctx, args)).toMatchObject({ persisted: true, session: { date: '2027-01-08' } })
  expect(calls[0]!.query).toContain('coach_id: { _eq: $userId }')
  expect(writes()[0]!.variables.snapshot).toMatchObject({
    version: 1, adjusted: true, exercises: [{ equipment: 'barbell', sets: [{ reps: 8, weightKg: 60 }, {}, {}, {}, {}] }],
  })

  data.workouts = [{ id: 'w' }]
  await expect(runSetPlannedLoads(ctx, args)).rejects.toThrow('déjà réalisée')
  data.program_sessions = []
  await expect(runSetPlannedLoads(ctx, args)).rejects.toThrow('introuvable')
})

it('droits demandés : lecture des séances, écriture du planning', () => {
  expect(getTool('list_planned_sessions')?.requiredScopes).toEqual(['read:workouts'])
  expect(getTool('set_planned_loads')?.requiredScopes).toEqual(['write:schedule'])
})
