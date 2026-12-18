import { describe, expect, it, vi } from 'vitest'

import {
  createSnapshotPublishGate,
  publishThroughGate,
  sameWatchStatus,
  snapshotContentKey,
} from '@/lib/wear/snapshot-publish-gate'
import { buildIdleWorkoutSnapshot, type WorkoutSnapshot } from '@/lib/wear/workout-sync-protocol'

function snapshot(overrides: Partial<WorkoutSnapshot> = {}): WorkoutSnapshot {
  return {
    ...buildIdleWorkoutSnapshot(),
    sessionId: '2026-12-17T10:00:00.000Z',
    title: 'Push',
    totalSteps: 6,
    ...overrides,
  }
}

function clock(start = 0) {
  let current = start
  return {
    now: () => current,
    advance: (ms: number) => {
      current += ms
    },
  }
}

describe('snapshot-publish-gate', () => {
  it('ignore updatedAt et restSecondsLeft dans la clé de contenu', () => {
    expect(snapshotContentKey(snapshot({ updatedAt: 'a', restSecondsLeft: 30 }))).toBe(
      snapshotContentKey(snapshot({ updatedAt: 'b', restSecondsLeft: 29 })),
    )
    expect(snapshotContentKey(snapshot({ activeStepIndex: 1 }))).not.toBe(
      snapshotContentKey(snapshot({ activeStepIndex: 2 })),
    )
  })

  it('publie le premier snapshot puis seulement si le contenu change', () => {
    const time = clock()
    const gate = createSnapshotPublishGate({ now: time.now })

    expect(gate.shouldPublish(snapshot())).toBe(true)
    time.advance(1000)
    expect(gate.shouldPublish(snapshot({ updatedAt: 'later' }))).toBe(false)
    expect(gate.shouldPublish(snapshot({ activeStepIndex: 1 }))).toBe(true)
  })

  it('pendant le repos : pas de publication à chaque seconde, resynchro périodique', () => {
    const time = clock()
    const gate = createSnapshotPublishGate({ now: time.now, restResyncMs: 10_000 })

    expect(gate.shouldPublish(snapshot({ isResting: true, restSecondsLeft: 90 }))).toBe(true)
    for (let second = 1; second < 10; second += 1) {
      time.advance(1000)
      expect(gate.shouldPublish(snapshot({ isResting: true, restSecondsLeft: 90 - second }))).toBe(
        false,
      )
    }
    time.advance(1000)
    expect(gate.shouldPublish(snapshot({ isResting: true, restSecondsLeft: 80 }))).toBe(true)
  })

  it('publie tout de suite un repos ajusté (+15 s) ou passé', () => {
    const time = clock()
    const gate = createSnapshotPublishGate({ now: time.now })

    gate.shouldPublish(snapshot({ isResting: true, restSecondsLeft: 60, restTargetSeconds: 60 }))
    time.advance(2000)
    expect(
      gate.shouldPublish(snapshot({ isResting: true, restSecondsLeft: 73, restTargetSeconds: 60 })),
    ).toBe(true)
    time.advance(1000)
    expect(gate.shouldPublish(snapshot({ isResting: false, restSecondsLeft: 0 }))).toBe(true)
  })

  it('force et reset republient', () => {
    const gate = createSnapshotPublishGate({ now: () => 0 })
    gate.shouldPublish(snapshot())
    expect(gate.shouldPublish(snapshot(), true)).toBe(true)
    gate.reset()
    expect(gate.shouldPublish(snapshot())).toBe(true)
  })

  it('compare les statuts montre champ par champ', () => {
    const base = { available: true, paired: true, hasRcoachWear: true }
    expect(sameWatchStatus(base, { ...base })).toBe(true)
    expect(sameWatchStatus(base, { ...base, available: false })).toBe(false)
  })
})

describe('publishThroughGate (F6)', () => {
  it('republie le même snapshot après un envoi raté', async () => {
    const gate = createSnapshotPublishGate()
    const publish = vi
      .fn<(s: WorkoutSnapshot) => Promise<void>>()
      .mockRejectedValueOnce(new Error('Data Layer indisponible'))
      .mockResolvedValue(undefined)

    await expect(publishThroughGate(gate, snapshot(), publish)).rejects.toThrow('Data Layer')
    await expect(publishThroughGate(gate, snapshot(), publish)).resolves.toBe(true)
    expect(publish).toHaveBeenCalledTimes(2)
  })

  it('n’envoie pas un snapshot inchangé après un envoi réussi', async () => {
    const gate = createSnapshotPublishGate()
    const publish = vi.fn(async () => {})
    await publishThroughGate(gate, snapshot(), publish)
    await expect(publishThroughGate(gate, snapshot(), publish)).resolves.toBe(false)
    expect(publish).toHaveBeenCalledTimes(1)
  })
})
