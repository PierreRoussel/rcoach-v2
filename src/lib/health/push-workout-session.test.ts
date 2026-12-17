import { describe, expect, it, vi } from 'vitest'

const writeMock = vi.hoisted(() => vi.fn(async () => undefined))
vi.mock('@/lib/health/health-connect-bridge', () => ({
  writeHealthConnectExerciseSession: writeMock,
}))

import {
  buildWorkoutClientRecordId,
  pushWorkoutSession,
} from '@/lib/health/push-workout-session'
import * as preferences from '@/lib/health/health-connect-preferences'

describe('buildWorkoutClientRecordId', () => {
  it('combines startedAt and title into a stable id', () => {
    expect(
      buildWorkoutClientRecordId({
        title: 'Push day',
        startedAt: '2026-06-21T10:00:00.000Z',
      }),
    ).toBe('2026-06-21T10:00:00.000Z:Push day')
  })
})

describe('pushWorkoutSession', () => {
  it('skips when sync is disabled', async () => {
    vi.spyOn(preferences, 'isHealthConnectSyncEnabled').mockReturnValue(false)

    const result = await pushWorkoutSession(
      {
        title: 'Legs',
        startedAt: '2026-06-21T10:00:00.000Z',
      },
      '2026-06-21T11:00:00.000Z',
    )

    expect(result).toEqual({ pushed: false, reason: 'disabled' })
  })
})

describe('pushWorkoutSession — cas limites', () => {
  it('écrit une session avec un identifiant stable (rejeu idempotent)', async () => {
    vi.spyOn(preferences, 'isHealthConnectSyncEnabled').mockReturnValue(true)
    writeMock.mockClear()
    const draft = { title: 'Legs', startedAt: '2026-06-21T23:30:00.000Z' }
    await pushWorkoutSession(draft, '2026-06-22T00:30:00.000Z')
    await pushWorkoutSession(draft, '2026-06-22T00:30:00.000Z')
    expect(writeMock).toHaveBeenCalledTimes(2)
    const ids = writeMock.mock.calls.map((call) => (call as unknown[])[0] as { clientRecordId: string })
    expect(ids[0].clientRecordId).toBe(ids[1].clientRecordId)
  })

  it.each([
    ['fin avant début (horloge reculée)', '2026-06-21T09:00:00.000Z'],
    ['fin égale au début', '2026-06-21T10:00:00.000Z'],
    ['date invalide', 'invalid'],
  ])('ignore une plage invalide : %s', async (_label, endedAt) => {
    vi.spyOn(preferences, 'isHealthConnectSyncEnabled').mockReturnValue(true)
    writeMock.mockClear()
    const result = await pushWorkoutSession(
      { title: 'Legs', startedAt: '2026-06-21T10:00:00.000Z' },
      endedAt,
    )
    expect(result).toEqual({ pushed: false, reason: 'invalid_range' })
    expect(writeMock).not.toHaveBeenCalled()
  })
})
