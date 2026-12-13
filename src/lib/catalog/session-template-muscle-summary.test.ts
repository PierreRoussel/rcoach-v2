import { describe, expect, it } from 'vitest'

import { summarizeTemplateMuscleGroups } from '@/lib/catalog/session-template-muscle-summary'

describe('summarizeTemplateMuscleGroups', () => {
  it('dédoublonne et trie les libellés FR', () => {
    const summary = summarizeTemplateMuscleGroups([
      { muscle_group: 'chest' },
      { exercise: { muscle_group: 'back' } },
      { muscle_group: 'chest' },
      { muscle_group: 'legs' },
    ])

    expect(summary).toBe('Dos, Jambes, Pectoraux')
  })

  it('retourne Corps entier si aucune ligne', () => {
    expect(summarizeTemplateMuscleGroups([])).toBe('Corps entier')
  })
})