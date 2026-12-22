import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { StrengthStory } from '@/components/strength/StrengthStory'
import { computeStrengthLevels, type StrengthLine } from '@/lib/strength/strength-level'
import {
  buildStrengthStory,
  canShareRanking,
  hasStrengthLevel,
  type StrengthStoryMode,
} from '@/lib/strength/strength-story'

const NOW = new Date('2026-12-22T12:00:00Z')

function line(name: string, weightKg: number): StrengthLine {
  return {
    id: name,
    equipment: 'barbell',
    workout: { id: name, started_at: '2026-12-12T18:00:00Z' },
    exercise: { id: name, name, equipment: 'barbell', is_public: true },
    sets: [{ id: name, weight_kg: weightKg, reps: 1, set_type: 'normal' }],
  }
}

function build(lines: StrengthLine[], age: number | null = 34) {
  return computeStrengthLevels({
    lines,
    weighIns: [{ weight_kg: 81.7, logged_at: '2026-12-12T08:00:00Z' }],
    sex: 'male',
    age,
    now: NOW,
  })
}

function render(lines: StrengthLine[], mode: StrengthStoryMode) {
  const html = renderToStaticMarkup(
    createElement(StrengthStory, { model: buildStrengthStory(build(lines), mode, NOW) }),
  )
  return html.replace(/<[^>]+>/g, '|').replace(/\u00a0/g, ' ')
}

const THREE_LIFTS = [line('Squat', 100), line('Bench Press', 130), line('Deadlift', 230)]

describe('image du niveau de force', () => {
  it('mode Charges : niveaux et 1RM, aucun classement', () => {
    const text = render(THREE_LIFTS, 'loads')
    expect(text).toContain('130 kg')
    expect(text).toContain('460 kg')
    expect(text).toContain('décembre 2026')
    expect(text).not.toMatch(/%|Top|Plus fort/)
  })

  it('mode Classement : aucune charge, niveau seul sous le percentile 25', () => {
    const text = render(THREE_LIFTS, 'ranking')
    expect(text).toMatch(/Plus fort que \d+ % des compétiteurs/)
    expect(text).not.toMatch(/\bkg\b/)
    const squat = buildStrengthStory(build(THREE_LIFTS), 'ranking', NOW).lifts[0]
    expect(squat).toMatchObject({ table: 'squat', detail: null })
  })

  it.each(['loads', 'ranking'] as const)('%s : ni poids, ni sexe, ni âge, ni date exacte', (mode) => {
    const text = render(THREE_LIFTS, mode)
    expect(text).not.toMatch(/81,7|82|homme|femme|34|\bans\b|12 déc|22 déc/i)
  })

  it('n’affiche pas les mouvements absents', () => {
    const story = buildStrengthStory(build([line('Bench Press', 130)]), 'loads', NOW)
    expect(story.lifts.map((tile) => tile.table)).toEqual(['bench'])
    expect(story.total).toBeNull()
  })

  it('classement indisponible si aucun mouvement n’atteint le percentile 25', () => {
    expect(canShareRanking(build([line('Bench Press', 60)]))).toBe(false)
    expect(canShareRanking(build([line('Bench Press', 130)]))).toBe(true)
  })

  it('rien à partager avant 18 ans', () => {
    expect(hasStrengthLevel(build(THREE_LIFTS, 17))).toBe(false)
    expect(hasStrengthLevel(build(THREE_LIFTS))).toBe(true)
  })
})
