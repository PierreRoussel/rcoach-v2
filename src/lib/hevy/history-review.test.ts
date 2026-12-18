import { describe, expect, it } from 'vitest'

import type { Exercise } from '@/lib/graphql/operations'
import {
  buildHistoryReviewItems,
  historyChoices,
  historyItemStatus,
  sortHistoryItemsForReview,
  summarizeHistoryReview,
} from '@/lib/hevy/history-review'

function exercise(id: string, name: string, nameFr: string, equipment: string, options = [equipment]): Exercise {
  return { id, name, name_fr: nameFr, muscle_group: 'other', equipment, equipment_options: options, is_public: true }
}

const catalog = [
  exercise('bench', 'Bench Press (Barbell)', 'Développé couché', 'barbell', ['barbell', 'dumbbell']),
  exercise('lateral-db', 'Lateral Raise (Dumbbell)', 'Élévations latérales (Haltères)', 'dumbbell'),
  exercise('lateral-cable', 'Cable Lateral Raise', 'Élévation latérale à la poulie', 'cable'),
  exercise('legpress', 'Leg Press', 'Presse à cuisses', 'machine'),
]

const summaries = [
  { name: 'Bench Press (Dumbbell)', workoutCount: 3, setCount: 9 },
  { name: 'Laterl Raise', workoutCount: 2, setCount: 6 },
  { name: 'Leg Curl', workoutCount: 1, setCount: 3 },
]

describe('revue d’un historique', () => {
  it('reconnu, à vérifier, non reconnu ; jamais de présélection d’un inconnu', () => {
    const items = buildHistoryReviewItems(summaries, catalog)
    expect(items.map(historyItemStatus)).toEqual(['ok', 'check', 'unknown'])
    expect(items[0]!.decision).toEqual({ kind: 'catalog', exerciseId: 'bench', equipment: 'dumbbell' })
    // « Leg Curl » n'est pas « Leg Press » : pas de faux positif.
    expect(items[2]!.decision).toBeNull()
    expect(summarizeHistoryReview(items)).toEqual({ ok: 1, check: 1, unknown: 1, ignored: 0 })
  })

  it('trie ce qui reste à traiter en premier', () => {
    const items = buildHistoryReviewItems(summaries, catalog)
    expect(sortHistoryItemsForReview(items).map((item) => item.key)).toEqual([
      'Leg Curl',
      'Laterl Raise',
      'Bench Press (Dumbbell)',
    ])
  })

  it('une validation ou un choix sort l’exercice de « à vérifier » ; ignorer est explicite', () => {
    const [bench, lateral, legCurl] = buildHistoryReviewItems(summaries, catalog)
    expect(historyItemStatus({ ...lateral!, confirmed: true })).toBe('ok')
    expect(historyItemStatus({ ...legCurl!, decision: { kind: 'ignore' }, confirmed: true })).toBe('ignored')

    const choose = historyChoices([bench!, { ...legCurl!, decision: { kind: 'ignore' } }])
    expect(choose('Bench Press (Dumbbell)')).toEqual({ exerciseId: 'bench', equipment: 'dumbbell' })
    expect(choose('Leg Curl')).toBeNull()
    expect(choose('Absent')).toBeNull()
  })

  it('applique les correspondances mémorisées', () => {
    const items = buildHistoryReviewItems([{ name: 'Leg Curl', workoutCount: 1, setCount: 3 }], catalog, [
      { alias_normalized: 'leg curl', exercise_id: 'legpress', equipment: 'machine' },
    ])
    expect(items[0]!.resolution.via).toBe('alias')
    expect(historyItemStatus(items[0]!)).toBe('ok')
  })
})
