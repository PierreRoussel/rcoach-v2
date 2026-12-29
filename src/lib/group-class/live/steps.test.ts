import { describe, expect, it } from 'vitest'

import type { ProgramTemplateSnapshot } from '@/lib/coach/program-snapshot'
import { buildLiveSteps, clockLabel, liveMoment } from '@/lib/group-class/live/steps'

const exercise = (exerciseName: string, sets: object[]) => ({ exerciseId: null, exerciseName, sets })
const program = (extra: object) => ({ sessionMode: 'standard', ...extra }) as unknown as ProgramTemplateSnapshot
const START = Date.parse('2027-01-12T18:00:00Z')
const at = new Date(START).toISOString()
const plain = (text = '') => text.replace(/\u00a0/g, ' ')

const steps = buildLiveSteps(
  program({
    exercises: [
      exercise('Pas chassés', [
        { setType: 'warmup', reps: 5, restSeconds: 60 },
        { durationSeconds: 40, restSeconds: 20 },
        { durationSeconds: 40, restSeconds: 20 },
      ]),
      exercise('Squats', [{ reps: 12, restSeconds: 60 }, { reps: 12, restSeconds: 60 }]),
    ],
  }),
)
const moment = (index: number, seconds: number, paused?: number) =>
  liveMoment(
    steps,
    { index, at, paused_at: paused === undefined ? null : new Date(START + paused * 1000).toISOString() },
    START + seconds * 1000,
  )!

describe('programme d’un live', () => {
  it('résume chaque exercice sans l’échauffement', () => {
    expect(steps.map((step) => [step.name, plain(step.detail), step.rounds])).toEqual([
      ['Pas chassés', '2 × 40 s', 2],
      ['Squats', '2 × 12 rép.', 2],
    ])
    expect(buildLiveSteps(null)).toEqual([])
  })

  it('enchaîne préparation, effort, repos, puis attend le coach', () => {
    expect(moment(0, -3)).toMatchObject({ state: 'ready', seconds: 3, name: 'Pas chassés' })
    expect(moment(0, 0)).toMatchObject({ state: 'work', seconds: 40, round: 'Tour 1 sur 2', next: { name: 'Repos' } })
    expect(moment(0, 39.5).seconds).toBe(1)
    expect(moment(0, 45)).toMatchObject({ state: 'rest', seconds: 15, next: { name: 'Pas chassés' } })
    expect(moment(0, 70)).toMatchObject({ state: 'work', round: 'Tour 2 sur 2', next: { name: 'Squats' } })
    // Pas de repos après le dernier tour.
    expect(moment(0, 101)).toMatchObject({ state: 'over', seconds: 0, next: { name: 'Squats' } })
  })

  it('compte le temps écoulé d’un exercice en répétitions', () => {
    expect(moment(1, 75)).toMatchObject({ state: 'open', seconds: 75, countdown: false, next: null })
    expect(moment(2, 0).state).toBe('done')
  })

  it('s’arrête en pause, quelle que soit l’heure de l’appareil', () => {
    expect(moment(0, 600, 10)).toMatchObject({ paused: true, state: 'work', seconds: 30 })
  })

  it('EMOM : un exercice par minute, à tour de rôle', () => {
    const emom = buildLiveSteps(
      program({
        sessionMode: 'emom',
        emomTotalMinutes: 4,
        emomIntervalSeconds: 60,
        exercises: [exercise('Burpees', [{ reps: 10 }]), exercise('Pompes', [{ reps: 15 }])],
      }),
    )
    const now = liveMoment(emom, { index: 0, at }, START + 65_000)!
    expect(now).toMatchObject({ name: 'Pompes', round: 'Minute 2 sur 4', seconds: 55, next: { name: 'Burpees' } })
  })

  it('écrit le chrono', () => {
    expect([clockLabel(24), clockLabel(-2), clockLabel(3_723)]).toEqual(['0:24', '0:00', '1:02:03'])
  })
})
