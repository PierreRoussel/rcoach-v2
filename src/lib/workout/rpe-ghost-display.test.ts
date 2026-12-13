import { describe, expect, it } from 'vitest'

import { formatRpeDisplay } from '@/lib/workout/rpe-values'

describe('RPE fantôme (affichage)', () => {
  it('formate la valeur cible comme la saisie athlète', () => {
    expect(formatRpeDisplay(8)).toBe('8')
    expect(formatRpeDisplay(7.5)).toBe('7.5')
  })
})