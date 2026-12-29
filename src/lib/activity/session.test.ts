import { describe, expect, it } from 'vitest'

import {
  activeSeconds,
  activityMarks,
  activityStatus,
  appendEvent,
  isRestorableActivity,
  MAX_ACTIVITY_SECONDS,
  removeLastMark,
  reopenEvents,
  splitDurations,
  startsInSeconds,
} from '@/lib/activity/session'
import type { ActivityEvent } from '@/lib/activity/types'

const s = (seconds: number) => seconds * 1_000
const start: ActivityEvent = { type: 'start', at: s(0) }
const lap = (seconds: number): ActivityEvent => ({ type: 'mark', at: s(seconds), kind: 'lap' })

describe('temps actif', () => {
  it('déduit les pauses et s’arrête à la fin', () => {
    const events: ActivityEvent[] = [
      start,
      { type: 'pause', at: s(60) },
      { type: 'resume', at: s(100) },
      { type: 'finish', at: s(130) },
    ]
    expect(activeSeconds(events, s(80))).toBe(60)
    expect(activeSeconds(events, s(110))).toBe(70)
    expect(activeSeconds(events, s(9_999))).toBe(90)
  })

  it('reste juste après des heures sans rendu, et borné à 24 h', () => {
    expect(activeSeconds([start], s(7_200))).toBe(7_200)
    expect(activeSeconds([start], s(200_000))).toBe(MAX_ACTIVITY_SECONDS)
  })
})

describe('compte à rebours', () => {
  const draft = { events: [{ type: 'start' as const, at: s(10) }], countdownSeconds: 10 }
  it('décompte puis lance le chrono à l’heure', () => {
    expect([0, 9.2, 10, 15].map((at) => startsInSeconds(draft, s(at)))).toEqual([10, 1, 0, 0])
    expect([5, 10, 15].map((at) => activeSeconds(draft.events, s(at)))).toEqual([0, 0, 5])
  })
  it('ne bloque pas une séance quand l’horloge recule', () => {
    expect(startsInSeconds(draft, s(-3_600))).toBe(0)
    expect(startsInSeconds({ events: draft.events }, s(5))).toBe(0)
  })
})

describe('journal', () => {
  it('ignore les gestes impossibles dans l’état courant', () => {
    const paused = appendEvent([start], { type: 'pause', at: s(10) })
    expect(appendEvent(paused, { type: 'pause', at: s(11) })).toBe(paused)
    expect(appendEvent(paused, lap(12))).toBe(paused)
    const finished = appendEvent(paused, { type: 'finish', at: s(20) })
    expect(activityStatus(finished)).toBe('finished')
    expect(appendEvent(finished, { type: 'resume', at: s(21) })).toBe(finished)
  })

  it('reste croissant quand l’horloge du téléphone recule', () => {
    const events = appendEvent([{ type: 'start', at: s(100) }], { type: 'pause', at: s(40) })
    expect(activeSeconds(events, s(200))).toBe(0)
    expect(events.at(-1)?.at).toBe(s(100))
  })

  it('compte les tours en temps actif et annule le dernier', () => {
    const events: ActivityEvent[] = [
      start,
      lap(90),
      { type: 'pause', at: s(100) },
      { type: 'resume', at: s(200) },
      lap(250),
    ]
    expect(splitDurations(activityMarks(events, 'lap'))).toEqual([90, 60])
    expect(activityMarks(removeLastMark(events, 'lap'), 'lap')).toHaveLength(1)
    expect(removeLastMark(events, 'autre')).toBe(events)
  })

  it('« Terminer » trop tôt : reprise en pause, sans compter l’attente', () => {
    const reopened = reopenEvents([start, { type: 'finish', at: s(50) }])
    expect(activityStatus(reopened)).toBe('paused')
    expect(activeSeconds(reopened, s(500))).toBe(50)
    const alreadyPaused: ActivityEvent[] = [start, { type: 'pause', at: s(30) }]
    expect(reopenEvents([...alreadyPaused, { type: 'finish', at: s(50) }])).toEqual(alreadyPaused)
  })
})

describe('isRestorableActivity', () => {
  const draft = {
    id: 'current',
    clientId: 'c',
    sportKey: 'running',
    sportLabel: 'Course',
    format: 'distance',
    events: [start],
    fields: {},
    perceivedEffort: null,
  }
  it('refuse un brouillon abîmé', () => {
    expect(isRestorableActivity(draft)).toBe(true)
    expect(isRestorableActivity({ ...draft, events: [] })).toBe(false)
    expect(isRestorableActivity({ ...draft, events: [{ type: 'start', at: NaN }] })).toBe(false)
    expect(isRestorableActivity(undefined)).toBe(false)
  })
})
