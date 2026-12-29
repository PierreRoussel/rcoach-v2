import { describe, expect, it } from 'vitest'

import { activityEffort } from '@/lib/activity/effort'
import { formatActivityDuration, formatClock } from '@/lib/activity/format'
import { readRecentSports, rememberSport } from '@/lib/activity/recent-sports'
import { activityDraftToSync, manualActivityError, manualActivityToSync } from '@/lib/activity/save'
import { searchSports, sortSportsByRecent, SPORTS } from '@/lib/activity/sports'
import type { ActivityDraft } from '@/lib/activity/types'
import { buildWorkoutInsertObject, classifyWorkoutSyncError } from '@/lib/graphql/sync-queue'

const T0 = Date.parse('2026-12-29T10:00:00.000Z')
const draft: ActivityDraft = {
  id: 'current',
  clientId: 'client-1',
  sportKey: 'running',
  sportLabel: 'Course',
  format: 'distance',
  events: [
    { type: 'start', at: T0 },
    { type: 'pause', at: T0 + 600_000 },
    { type: 'resume', at: T0 + 900_000 },
    { type: 'finish', at: T0 + 1_500_000 },
  ],
  fields: {},
  perceivedEffort: 6,
}

describe('enregistrement', () => {
  it('envoie une séance normale, avec son activité et son ressenti à part', () => {
    const payload = activityDraftToSync(draft, { distanceM: 4_000.4, details: { v: 1 } })
    const object = buildWorkoutInsertObject(payload, '2030-01-01T00:00:00.000Z')
    expect(object).toMatchObject({
      title: 'Course',
      started_at: '2026-12-29T10:00:00.000Z',
      ended_at: '2026-12-29T10:25:00.000Z',
      session_mode: 'circuit',
      client_id: 'client-1',
      workout_exercises: { data: [] },
      activity: { data: { sport_key: 'running', format: 'distance', entry: 'live', moving_seconds: 1_200, distance_m: 4_000 } },
      feedback: { data: { perceived_effort: 6 } },
    })
  })

  it('n’ajoute rien aux séances de musculation', () => {
    const object = buildWorkoutInsertObject({ title: 'Dos', startedAt: draft.sportLabel, exercises: [] }, 'x')
    expect(object).not.toHaveProperty('activity')
    expect(object).not.toHaveProperty('feedback')
  })

  it('garde en file une séance refusée parce que la table n’est pas déployée', () => {
    const missing = (field: string) =>
      new Error(`field '${field}' not found in type: 'workouts_insert_input'`)
    expect(classifyWorkoutSyncError(missing('activity'))).toBe('retry')
    expect(classifyWorkoutSyncError(missing('feedback'))).toBe('retry')
    expect(classifyWorkoutSyncError(missing('autre'))).toBe('permanent')
  })

  it('séance déjà faite : durée et dates cohérentes', () => {
    const startedAt = new Date(T0)
    const now = new Date(T0 + 3_600_000)
    expect(manualActivityError({ startedAt, minutes: 60 }, now)).toBeNull()
    expect(manualActivityError({ startedAt, minutes: 61 }, now)).toMatch(/futur/)
    expect(manualActivityError({ startedAt, minutes: 0 }, now)).toMatch(/durée/)
    expect(manualActivityError({ startedAt: new Date('x'), minutes: 10 }, now)).toMatch(/date/)
    const payload = manualActivityToSync(
      { clientId: 'c', sport: { key: 'yoga', label: 'Yoga', format: 'class' }, startedAt, minutes: 60, fields: {}, perceivedEffort: null },
      { details: { v: 1 } },
    )
    expect(payload.endedAt).toBe('2026-12-29T11:00:00.000Z')
    expect(payload.activity).toMatchObject({ entry: 'manual', moving_seconds: 3_600, distance_m: null })
  })
})

describe('effort', () => {
  it('suit la durée et le ressenti, sur 21', () => {
    expect(activityEffort(3_600, null)).toBeNull()
    expect(activityEffort(3_600, 6)).toBe(15)
    expect(activityEffort(12 * 60, 9)).toBeLessThan(activityEffort(90 * 60, 5)!)
    expect(activityEffort(86_400, 10)).toBeLessThanOrEqual(21)
  })
})

describe('sports', () => {
  it('clés uniques, valables en base', () => {
    const keys = SPORTS.map((sport) => sport.key)
    expect(new Set(keys).size).toBe(keys.length)
    expect(keys.filter((key) => !/^[a-z0-9_]{1,40}$/.test(key))).toEqual([])
  })
  it('trouve sans accent ni nom exact', () => {
    expect(searchSports('velo').map((sport) => sport.key)).toContain('cycling')
    expect(searchSports('  Footing ')[0]?.key).toBe('running')
    expect(searchSports('CrossFit')[0]?.label).toBe('Cross-training')
    expect(searchSports('cross training')[0]?.key).toBe('crossfit')
    expect(searchSports('quidditch')).toEqual([])
  })
  it('remonte les derniers pratiqués', () => {
    const data = new Map<string, string>()
    const store = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) }
    rememberSport('yoga', store)
    rememberSport('padel', store)
    rememberSport('yoga', store)
    expect(readRecentSports(store)).toEqual(['yoga', 'padel'])
    expect(sortSportsByRecent(['yoga', 'padel']).slice(0, 3).map((sport) => sport.key)).toEqual(['yoga', 'padel', 'running'])
  })
})

describe('durées', () => {
  it('s’écrivent simplement', () => {
    expect(formatClock(3_845)).toBe('1:04:05')
    expect(formatClock(59)).toBe('0:59')
    expect(formatActivityDuration(3_900)).toBe('1 h 05')
    expect(formatActivityDuration(20)).toBe('1 min')
  })
})
