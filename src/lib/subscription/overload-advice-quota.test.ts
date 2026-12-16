import { afterEach, describe, expect, it, vi } from 'vitest'

import { exerciseInstanceKey } from '@/lib/workout/exercise-instance-key'
import {
  getFreeOverloadAdviceState,
  markFreeOverloadAdviceUsed,
  pickDailyOverloadExerciseId,
  resolveDailyOverloadExerciseId,
} from '@/lib/subscription/overload-advice-quota'

describe('overload-advice-quota', () => {
  const userId = 'user-1'
  const date = new Date('2026-07-07T10:00:00.000Z')
  const exerciseIds = ['ex-a', 'ex-b', 'ex-c']

  it('picks a stable exercise for the day', () => {
    const first = pickDailyOverloadExerciseId(userId, '2026-07-07', exerciseIds)
    const second = pickDailyOverloadExerciseId(userId, '2026-07-07', exerciseIds)
    expect(first).toBe(second)
    expect(exerciseIds).toContain(first)
  })

  it('tracks free advice usage once per day', () => {
    const dailyExerciseId = resolveDailyOverloadExerciseId(userId, exerciseIds, date)
    expect(dailyExerciseId).toBeTruthy()

    const used = markFreeOverloadAdviceUsed(userId, dailyExerciseId!, date)
    expect(used.used).toBe(true)
    expect(used.exerciseId).toBe(dailyExerciseId)
  })

  it('distinguishes two equipments of the same movement', () => {
    const keys = [exerciseInstanceKey('squat', 'barbell'), exerciseInstanceKey('squat', 'dumbbell')]
    const daily = resolveDailyOverloadExerciseId('user-instances', keys, date)
    expect(keys).toContain(daily)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('reads the legacy exerciseId format without offering a second advice', () => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    })
    const legacyUser = 'user-legacy'
    localStorage.setItem(
      `overload-advice-free:${legacyUser}:2026-07-07`,
      JSON.stringify({ dateKey: '2026-07-07', used: true, exerciseId: 'squat' }),
    )
    const keys = [exerciseInstanceKey('bench', 'barbell'), exerciseInstanceKey('squat', 'dumbbell')]

    expect(resolveDailyOverloadExerciseId(legacyUser, keys, date)).toBe(keys[1])
    expect(getFreeOverloadAdviceState(legacyUser, date).used).toBe(true)
  })
})
