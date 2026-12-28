import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { WeekStory } from '@/components/stats/WeekStory'
import type { PersonalRecordHit } from '@/lib/stats/personal-records'
import { resolveRecapWeek } from '@/lib/stats/recap-week'
import { buildWeekTraining, type WeekNutrition, type WeekTraining } from '@/lib/stats/week-recap'
import {
  buildWeekStory,
  formatWeekDuration,
  formatWeekRecord,
  type WeekStoryMode,
} from '@/lib/stats/week-story'
import { line, workout } from '@/lib/stats/workout-fixture'

const NOW = new Date(2026, 11, 28, 12)
const WEEK = resolveRecapWeek('2026-12-21', NOW)
const NUTRITION: WeekNutrition = { loggedDays: 6, averagedDays: 6, avgKcal: 2345, avgProteinG: 152 }

const TRAINING = buildWeekTraining(
  [
    {
      ...workout(new Date(2026, 11, 22, 18, 37).toISOString(), line('Bench Press', [[10, 60]], { equipment: 'barbell' })),
      title: 'Séance secrète',
      ended_at: new Date(2026, 11, 22, 19, 42).toISOString(),
    },
  ],
  WEEK,
)

function record(name: string, extra: Partial<PersonalRecordHit> = {}): PersonalRecordHit {
  return {
    exerciseId: name, equipment: 'barbell', exerciseName: name, weightKg: 85, reps: 5,
    durationSeconds: null, isAddedLoad: false, previousBest: 80, kinds: ['oneRm'], ...extra,
  }
}

function build(
  mode: WeekStoryMode,
  input: { training?: WeekTraining; records?: PersonalRecordHit[] | null; nutrition?: WeekNutrition | null; week?: typeof WEEK } = {},
) {
  return buildWeekStory({
    week: WEEK, training: TRAINING, records: [], nutrition: NUTRITION, mode,
    recordName: (hit) => hit.exerciseName, ...input,
  })
}

const text = (model: ReturnType<typeof build>) =>
  renderToStaticMarkup(createElement(WeekStory, { model })).replace(/<[^>]+>/g, '|')

describe('contenu de l’image', () => {
  it.each(['training', 'food'] as const)('%s : ni poids, ni calories, ni titre ou heure de séance', (mode) => {
    const model = build(mode, { records: [record('Squat')] })
    expect(Object.keys(model).sort()).toEqual(
      ['days', 'eyebrow', 'food', 'headline', 'muscles', 'range', 'records', 'stats'],
    )
    const shown = `${JSON.stringify(model)} ${text(model)}`
    expect(shown).not.toMatch(/kcal|calorie|2345|2 345|poids|bpm|objectif|secrète|18:37|18 h/i)
  })

  it('alimentation : seulement en mode « food », avec au moins 3 jours suivis', () => {
    expect(build('food').food).toBe('6 jours suivis sur 7 · 152 g de protéines/j')
    expect(text(build('food'))).not.toContain('Muscles les plus travaillés')
    expect(build('training').food).toBeNull()
    expect(text(build('training'))).not.toMatch(/protéines|suivis/)
    expect(build('food', { nutrition: { ...NUTRITION, loggedDays: 2 } }).food).toBeNull()
    expect(build('food', { nutrition: null }).food).toBeNull()
  })

  it('volume : hausse affichée, baisse jamais', () => {
    const volume = (volumeChangePct: number) =>
      build('training', { training: { ...TRAINING, volumeChangePct } }).stats.find(({ label }) => label === 'Volume')
    expect(volume(12)).toEqual({ label: 'Volume', value: '600 kg', change: '+12 %' })
    expect(volume(-20)?.change).toBeNull()
    expect(volume(0)?.change).toBeNull()
  })

  it('sans charge : reps, sinon séries, sinon rien', () => {
    const labels = (totals: Partial<WeekTraining['totals']>) =>
      build('training', {
        training: { ...TRAINING, durationMinutes: null, totals: { volume: 0, reps: 0, sets: 0, loadedSets: 0, ...totals } },
      }).stats.map(({ label, value }) => `${label} ${value}`)
    expect(labels({ reps: 40, sets: 4 })).toEqual(['Reps 40'])
    expect(labels({ sets: 2 })).toEqual(['Séries 2'])
    expect(labels({})).toEqual([])
  })

  it('records illisibles absents ; 4 records : 3 lignes et le bon total', () => {
    expect(build('training', { records: null }).records).toBeNull()
    expect(build('training', { records: [record('A')] }).records?.title).toBe('1 nouveau record')
    const four = build('training', { records: ['A', 'B', 'C', 'D'].map((name) => record(name)) }).records
    expect(four?.title).toBe('4 nouveaux records')
    expect(four?.rows.map(({ name }) => name)).toEqual(['A', 'B', 'C'])
  })

  it('semaine en cours annoncée comme telle', () => {
    expect(build('training').eyebrow).toBe('Ma semaine')
    expect(build('training', { week: resolveRecapWeek(undefined, NOW) }).eyebrow).toBe('Ma semaine en cours')
  })
})

describe('formats', () => {
  it.each([[45, '45 min'], [65, '1 h 05'], [720, '12 h']])('%d min → %s', (minutes, expected) => {
    expect(formatWeekDuration(minutes)).toBe(expected)
  })
  it('records', () => {
    expect(formatWeekRecord(record('Squat'))).toBe('85 kg × 5')
    expect(formatWeekRecord(record('Dips', { weightKg: 20, isAddedLoad: true }))).toBe('+20 kg × 5')
    expect(formatWeekRecord(record('Pull Up', { weightKg: null, reps: 14 }))).toBe('14 reps')
    expect(formatWeekRecord(record('Plank', { weightKg: null, reps: null, durationSeconds: 70 }))).toMatch(/^1:10/)
  })
})
