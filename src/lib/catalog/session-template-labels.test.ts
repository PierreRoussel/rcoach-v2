import { describe, expect, it } from 'vitest'

import {
  formatCatalogEntryMeta,
  formatCatalogTemplateCount,
} from '@/lib/catalog/session-template-labels'

describe('formatCatalogEntryMeta', () => {
  it('joins level label, duration and muscles', () => {
    expect(
      formatCatalogEntryMeta({
        level: 'debutant',
        durationMinutes: 45,
        muscleSummary: 'Pectoraux, triceps',
      }),
    ).toBe('Débutant · 45 min · Pectoraux, triceps')
  })

  it('skips missing duration and muscles, keeps unknown levels', () => {
    expect(formatCatalogEntryMeta({ level: 'expert', durationMinutes: null })).toBe('expert')
  })
})

describe('formatCatalogTemplateCount', () => {
  it('handles singular and plural', () => {
    expect(formatCatalogTemplateCount(1)).toBe('1 modèle officiel')
    expect(formatCatalogTemplateCount(12)).toBe('12 modèles officiels')
  })
})
