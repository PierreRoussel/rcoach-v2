import { describe, expect, it } from 'vitest'

import { buildPreviewRecapModel } from './recap-preview-fixture'
import { sharedExtrasToRecapExtras, toPublicRecapModel } from './shared-recap'

describe('sharedExtrasToRecapExtras', () => {
  it('null si la séance est introuvable', () => {
    expect(sharedExtrasToRecapExtras(null)).toBeNull()
    expect(sharedExtrasToRecapExtras(undefined)).toBeNull()
  })

  it('reprend horodatages et FC, sans session_mode (non public)', () => {
    const extras = sharedExtrasToRecapExtras({
      id: 'w1',
      workout_exercises: [{ id: 'we1', sets: [{ set_index: 0, completed_at: '2026-01-01T10:00:00Z' }] }],
      heart_rate: { per_minute: '{100,120}', zone_minutes: '{1,1,0,0,0}', avg_bpm: 110, max_bpm: 120 },
    })
    expect(extras).toEqual({
      id: 'w1',
      session_mode: null,
      workout_exercises: [{ id: 'we1', sets: [{ set_index: 0, completed_at: '2026-01-01T10:00:00Z' }] }],
      heart_rate: { per_minute: '{100,120}', zone_minutes: '{1,1,0,0,0}', avg_bpm: 110, max_bpm: 120 },
    })
  })
})

describe('toPublicRecapModel', () => {
  it("retire tout ce qui dépend de l'historique", () => {
    for (const wear of [false, true]) {
      const source = buildPreviewRecapModel(wear)
      const model = toPublicRecapModel(source)
      expect(model.records).toEqual([])
      expect(model.bestRecord).toBeNull()
      expect(model.progressions).toEqual([])
      expect(model.tonnageChange).toBeNull()
      expect(model.load.deltaVsAverage).toBeNull()
      expect(model.effort?.deltaVsAverage ?? null).toBeNull()
      expect(model.tonnageKg).toBe(source.tonnageKg)
      expect(model.heart).toEqual(source.heart)
      expect(model.load.score).toBe(source.load.score)
    }
  })
})
