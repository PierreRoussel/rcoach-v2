import { describe, expect, it } from 'vitest'

import {
  findDuplicateWorkoutIndexes,
  historyImportRange,
  startMinuteKey,
} from '@/lib/hevy/history-duplicates'
import { parseHistoryCsv } from '@/lib/hevy/import'

describe('startMinuteKey', () => {
  it('ignore le fuseau d’écriture : même instant, même minute', () => {
    expect(startMinuteKey('2026-12-16T17:00:00.000Z')).toBe(startMinuteKey('2026-12-16T18:00:00+01:00'))
    expect(startMinuteKey('2026-12-16T17:00:00+00:00')).toBe(startMinuteKey('2026-12-16T12:00:00-05:00'))
  })

  it('frontière de minute : 59 s restent dans la minute, 60 s passent à la suivante', () => {
    const base = startMinuteKey('2026-12-16T17:00:00Z')
    expect(startMinuteKey('2026-12-16T17:00:59.999Z')).toBe(base)
    expect(startMinuteKey('2026-12-16T17:01:00Z')).toBe(base! + 1)
    expect(startMinuteKey('2026-12-16T16:59:59.999Z')).toBe(base! - 1)
  })

  it('date illisible : null', () => {
    expect(startMinuteKey('pas une date')).toBeNull()
  })
})

describe('findDuplicateWorkoutIndexes', () => {
  const workouts = [
    { startedAt: '2026-12-17T06:30:00.000Z' },
    { startedAt: '2026-12-16T17:00:00.000Z' },
    { startedAt: '2026-12-15T17:00:00.000Z' },
  ]

  it('repère les séances déjà présentes à la minute près, quel que soit le fuseau renvoyé', () => {
    const existing = [
      { started_at: '2026-12-17T07:30:00+01:00' },
      { started_at: '2026-12-16T17:00:42.123+00:00' },
    ]
    expect([...findDuplicateWorkoutIndexes(workouts, existing)]).toEqual([0, 1])
  })

  it('une minute d’écart n’est pas un doublon', () => {
    const existing = [{ started_at: '2026-12-16T17:01:00+00:00' }, { started_at: '2026-12-15T16:59:59+00:00' }]
    expect(findDuplicateWorkoutIndexes(workouts, existing).size).toBe(0)
  })

  it('aucune séance existante : aucun doublon', () => {
    expect(findDuplicateWorkoutIndexes(workouts, []).size).toBe(0)
  })

  it('réimport du même fichier CSV : toutes les séances sont des doublons', () => {
    const csv = [
      '"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"',
      '"Push Day","16 Dec 2026, 18:00","16 Dec 2026, 19:05","","Bench Press (Barbell)","","",0,"normal",80,8,,,',
      '"Leg Day","17 Dec 2026, 07:30","17 Dec 2026, 08:40","","Squat (Barbell)","","",0,"normal",100,5,,,',
    ].join('\n')
    const first = parseHistoryCsv(csv).workouts
    // Ce que la base renvoie après le premier import (timestamptz, décalage explicite).
    const saved = first.map((workout) => ({ started_at: workout.startedAt.replace('Z', '+00:00') }))
    const again = parseHistoryCsv(csv).workouts
    expect(findDuplicateWorkoutIndexes(again, saved).size).toBe(2)
  })
})

describe('historyImportRange', () => {
  it('couvre de la première à la dernière minute du fichier', () => {
    const range = historyImportRange([
      { startedAt: '2026-12-16T17:00:30.000Z' },
      { startedAt: '2026-12-17T06:30:00.000Z' },
    ])
    expect(range?.start.toISOString()).toBe('2026-12-16T17:00:00.000Z')
    expect(range?.end.toISOString()).toBe('2026-12-17T06:30:59.999Z')
  })

  it('fichier sans date lisible : pas de plage', () => {
    expect(historyImportRange([])).toBeNull()
    expect(historyImportRange([{ startedAt: 'invalide' }])).toBeNull()
  })
})
