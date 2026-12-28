import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import {
  adjustProgramSnapshot,
  parseProgramTemplateSnapshot,
  snapshotToPlannedLines,
  type ProgramTemplateSnapshot,
} from '@/lib/coach/program-snapshot'
import { expandSessionOccurrences, type ScheduledSession } from '@/lib/schedule/expand-occurrences'
import {
  applyPlannedLoads,
  buildPlannedLoads,
  fillWorkingSets,
  movedPlannedLoads,
  parsePlannedLoads,
  plannedLoadsForDate,
  reuseLastLoads,
  toPlannedSet,
  type PlannedLine,
} from '@/lib/schedule/planned-loads'

const set = (reps: number, weightKg: number, setType = 'normal') =>
  toPlannedSet({ reps, weightKg, setType, restSeconds: 90 })
const bench: PlannedLine = { exerciseId: 'bench', exerciseName: 'Développé couché', sets: [set(10, 70), set(10, 70), set(10, 70)] }
const row: PlannedLine = { exerciseId: 'row', exerciseName: 'Rowing', sets: [set(12, 50)] }
const fiveByEight = fillWorkingSets(bench.sets, { count: 5, reps: 8, weightKg: 60 })
const loads = buildPlannedLoads('tpl', [bench, row], [{ ...bench, sets: fiveByEight }, row])!

const weekly: ScheduledSession = {
  id: 's1',
  title: 'Push',
  workout_template_id: 'tpl',
  recurrence_type: 'weekly',
  weekdays: [5],
  scheduled_date: null,
  time_local: null,
  start_date: '2027-01-01',
  end_date: null,
  is_active: true,
  planned_loads: { '2027-01-08': loads },
}

describe('charges prévues par date', () => {
  it('5 × 8 à 60 kg le 8 janvier, sans toucher aux autres vendredis', () => {
    const occurrences = expandSessionOccurrences(weekly, new Date(2027, 0, 1), new Date(2027, 0, 15))
    expect(occurrences.map((o) => [o.date, Boolean(o.plannedLoads)])).toEqual([
      ['2027-01-01', false],
      ['2027-01-08', true],
      ['2027-01-15', false],
    ])
    const [line] = occurrences[1]!.plannedLoads!.exercises
    expect(line!.sets).toHaveLength(5)
    expect(line!.sets.every((s) => s.reps === 8 && s.weightKg === 60)).toBe(true)
  })

  it('n’enregistre que les exercices modifiés, rien si tout est identique', () => {
    expect(loads.exercises.map((e) => e.exerciseId)).toEqual(['bench'])
    expect(buildPlannedLoads('tpl', [bench, row], [bench, row])).toBeNull()
  })

  it('ignore les charges si la planification vise un autre modèle ou si la donnée est illisible', () => {
    expect(plannedLoadsForDate({ '2027-01-08': loads }, '2027-01-08', 'autre')).toBeNull()
    expect(plannedLoadsForDate(undefined, '2027-01-08', 'tpl')).toBeNull()
    expect(parsePlannedLoads({ version: 2 })).toBeNull()
  })

  it('garde le tempo du modèle, retire la fourchette et le % contredits', () => {
    const line = {
      exerciseId: 'bench',
      sets: [{ setIndex: 0, ...set(8, 70), tempo: '3110', repsMax: 12, targetPercent1rm: 75, isAmrap: true }],
    }
    const [applied] = applyPlannedLoads([line], loads)
    expect(applied!.sets).toHaveLength(5)
    // Même nombre de reps : la fourchette reste ; charge différente : le % du 1RM tombe.
    expect(applied!.sets[4]).toMatchObject({ setIndex: 4, weightKg: 60, reps: 8, tempo: '3110', repsMax: 12, targetPercent1rm: null })
    const [other] = applyPlannedLoads([{ ...line, sets: [{ ...line.sets[0]!, reps: 10 }] }], loads)
    expect(other!.sets[0]).toMatchObject({ repsMax: null, isAmrap: false })
  })

  it('apparie dans l’ordre un exercice présent deux fois', () => {
    const second = { ...bench, sets: [set(20, 40)] }
    const edited = { ...second, sets: [set(15, 45)] }
    const planned = buildPlannedLoads('tpl', [bench, second], [bench, edited])
    const indexed = [bench, second].map((l) => ({ ...l, sets: l.sets.map((s, setIndex) => ({ ...s, setIndex })) }))
    const applied = applyPlannedLoads(indexed, planned)
    expect(applied[0]!.sets.map((s) => s.weightKg)).toEqual([70, 70, 70])
    expect(applied[1]!.sets.map((s) => s.weightKg)).toEqual([45])
  })

  it('le remplissage rapide garde l’échauffement', () => {
    const filled = fillWorkingSets([set(10, 20, 'warmup'), set(10, 70)], { count: 2, reps: 8, weightKg: 60 })
    expect(filled.map((s) => [s.setType, s.weightKg])).toEqual([['warmup', 20], ['normal', 60], ['normal', 60]])
  })

  it('une séance ponctuelle déplacée emporte ses charges', () => {
    const before = { recurrence_type: 'once', scheduled_date: '2027-01-08', planned_loads: { '2027-01-08': loads } }
    expect(movedPlannedLoads(before, { recurrence_type: 'once', scheduled_date: '2027-01-09' })).toEqual({
      planned_loads: { '2027-01-09': loads },
    })
    expect(movedPlannedLoads(before, { recurrence_type: 'once', scheduled_date: '2027-01-08' })).toEqual({})
  })
})

describe('séance de programme coach adaptée', () => {
  it('reste lisible par le format actuel et marque la copie comme adaptée', () => {
    const snapshot: ProgramTemplateSnapshot = {
      version: 1,
      templateId: 'tpl',
      name: 'Push',
      defaultRestSeconds: 90,
      sessionMode: 'circuit',
      emomIntervalSeconds: null,
      emomTotalMinutes: null,
      capturedAt: '2026-12-27T00:00:00Z',
      exercises: [{ exerciseId: 'bench', exerciseName: 'Bench', muscleGroup: null, equipment: 'barbell', sets: bench.sets }],
    }
    const [line] = snapshotToPlannedLines(snapshot)
    const adjusted = parseProgramTemplateSnapshot(
      JSON.parse(JSON.stringify(adjustProgramSnapshot(snapshot, [{ ...line!, sets: fiveByEight }]))),
    )!
    expect(adjusted.adjusted).toBe(true)
    expect(adjusted.exercises[0]!.sets).toEqual(fiveByEight)
    expect(snapshot.exercises[0]!.sets).toHaveLength(3)
  })
})

it('la colonne planned_loads est lisible et modifiable par son propriétaire', () => {
  const yaml = readFileSync('nhost/metadata/databases/default/tables/public_scheduled_sessions.yaml', 'utf8')
  const [select, rest] = yaml.split('insert_permissions:')
  expect(select).toContain('- planned_loads')
  expect(rest!.split('update_permissions:')[1]).toContain('- planned_loads')
})

describe('reuseLastLoads', () => {
  it('reprend charges et répétitions, garde échauffement, repos et RPE cible', () => {
    const planned = [set(10, 40, 'warmup'), { ...set(8, 70), restSeconds: 120, targetRpe: 8 }]
    const next = reuseLastLoads(planned, [set(5, 30, 'warmup'), set(8, 80), set(7, 80)])
    expect(next.map((item) => [item.setType, item.reps, item.weightKg])).toEqual([
      ['warmup', 10, 40],
      ['normal', 8, 80],
      ['normal', 7, 80],
    ])
    expect(next[2]).toMatchObject({ restSeconds: 120, targetRpe: 8 })
  })

  it('ne change rien sans série de travail', () => {
    const planned = [set(8, 70)]
    expect(reuseLastLoads(planned, [set(5, 30, 'warmup')])).toBe(planned)
  })
})
