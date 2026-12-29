import { describe, expect, it } from 'vitest'

import {
  buildClassResult,
  classInfo,
  classSummary,
  draftMoments,
  fillFromLast,
  leastWorkedZone,
  petalGrowth,
  recentClasses,
} from '@/components/activity/formats/class/logic'
import type { ActivityDraft, ActivityResult, WorkoutActivity } from '@/lib/activity/types'

const draft = (...marks: number[]): ActivityDraft => ({
  id: 'current',
  clientId: 'c',
  sportKey: 'pilates',
  sportLabel: 'Pilates',
  format: 'class',
  events: [{ type: 'start', at: 0 }, ...marks.map((t) => ({ type: 'mark' as const, at: t * 1_000, kind: 'moment' }))],
  fields: {},
  perceivedEffort: null,
})
/** Aller-retour par la base : le JSON relu doit redonner la même séance. */
const saved = (details: ActivityResult['details'], startedAt?: string): WorkoutActivity => ({
  workout_id: 'w',
  sport_key: 'pilates',
  sport_label: 'Pilates',
  format: 'class',
  entry: 'live',
  moving_seconds: 3_000,
  distance_m: null,
  details: JSON.parse(JSON.stringify(details)) as ActivityResult['details'],
  workout: { started_at: startedAt },
})

describe('enregistrement', () => {
  it('sans rien remplir, rien de vide ne part', () => {
    expect(buildClassResult({ sportKey: 'pilates', fields: {} })).toEqual({ details: { v: 2 } })
    expect(buildClassResult({ sportKey: 'pilates', fields: { style: '', zones: { core: 0 }, teacher: '  ', labels: {} } })).toEqual({
      details: { v: 2 },
    })
  })

  it('garde style, zones, détails et noms des moments', () => {
    const [, second] = draftMoments(draft(760, 1_510))
    const { details } = buildClassResult({
      sportKey: 'pilates',
      draft: draft(760, 1_510),
      fields: {
        style: 'reformer',
        zones: { core: 3, arms: 0, legs: 1 },
        teacher: ' Claire ',
        labels: { [second!.key]: 'Teaser' },
      },
    })
    expect(details).toEqual({
      v: 2,
      style: 'reformer',
      zones: { core: 3, legs: 1 },
      teacher: 'Claire',
      moments: [{ t: 760 }, { t: 1_510, label: 'Teaser' }],
    })
    expect(classSummary(saved(details))).toBe('50 min, Reformer avec Claire')
  })

  it('oublie les ressorts si le style n’en a plus', () => {
    const build = (style: string) => buildClassResult({ sportKey: 'pilates', fields: { style, springs: '2 rouges' } }).details
    expect(build('reformer')).toMatchObject({ springs: '2 rouges' })
    expect(build('mat')).not.toHaveProperty('springs')
  })

  it('un moment annulé puis refait ne reprend pas le nom du précédent', () => {
    const [first] = draftMoments(draft(760))
    const { details } = buildClassResult({ sportKey: 'pilates', draft: draft(900), fields: { labels: { [first!.key]: 'Teaser' } } })
    expect(details.moments).toEqual([{ t: 900 }])
  })

  it('tient dans la limite de la base, même tout rempli', () => {
    const long = '€'.repeat(5_000)
    const many = draft(...Array.from({ length: 400 }, (_, index) => index * 10))
    const { details } = buildClassResult({
      sportKey: 'pilates',
      draft: many,
      fields: {
        style: 'reformer',
        teacher: long,
        place: long,
        springs: long,
        note: long,
        labels: Object.fromEntries(draftMoments(many).map(({ key }) => [key, long])),
      },
    })
    expect(details.moments).toHaveLength(100)
    expect(new TextEncoder().encode(JSON.stringify(details)).length).toBeLessThan(65_536)
  })
})

describe('relecture', () => {
  it('lit la version 1 et ignore un détail abîmé', () => {
    const old = saved({ v: 1, moments: [{ t: 760 }] })
    expect(classInfo(old).moments).toEqual([{ t: 760, label: undefined }])
    expect(classSummary(old)).toBe('50 min, 1 moment marqué')
    const broken = classInfo(saved({ v: 9, zones: { core: 7, back: 'x', legs: 2 }, teacher: 4, moments: [null, 3] }))
    expect(broken).toMatchObject({ zones: { legs: 2 }, moments: [] })
    expect(broken.teacher).toBeUndefined()
    expect(classSummary(saved({ v: 2, style: 'inconnu' }))).toBe('50 min')
  })
})

describe('comme la dernière fois', () => {
  const last = saved({ v: 2, style: 'reformer', teacher: 'Claire', springs: '2 rouges', note: 'Super', zones: { core: 3 } })
  it('reprend le cadre, jamais la note ni les zones', () => {
    expect(fillFromLast({}, last)).toEqual({ style: 'reformer', teacher: 'Claire', springs: '2 rouges' })
  })
  it('ne remplace pas ce qui est saisi', () => {
    expect(fillFromLast({ teacher: 'Sam', style: 'mat' }, last)).toEqual({})
  })
})

describe('régularité', () => {
  const day = (value: string) => saved({ v: 2 }, `2026-${value}T10:00:00Z`)
  it('compte les 30 derniers jours, ce cours compris', () => {
    expect(recentClasses(day('12-29'), [day('12-20'), day('11-30'), day('11-01')])).toBe(3)
    expect(recentClasses(saved({ v: 2 }), [day('12-20')])).toBe(0)
  })
  it('nomme la zone la moins travaillée, sans égalité et à partir de trois cours', () => {
    const full = saved({ v: 2, zones: { core: 2, back: 2, hips: 2, legs: 2, arms: 1, mobility: 2 } })
    expect(leastWorkedZone([full, full, full])?.key).toBe('arms')
    expect(leastWorkedZone([full, full])).toBeNull()
    expect(leastWorkedZone([full, full, saved({ v: 2 })])).toBeNull()
    const tie = saved({ v: 2, zones: { core: 2 } })
    expect(leastWorkedZone([tie, tie, tie])).toBeNull()
  })
})

describe('fleur', () => {
  it('un pétale par dizaine de minutes, douze au plus', () => {
    expect(petalGrowth(0)).toEqual([0])
    expect(petalGrowth(900)).toEqual([1, 0.5])
    expect(petalGrowth(36_000)).toHaveLength(12)
  })
})
