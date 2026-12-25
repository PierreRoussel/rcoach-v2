import { describe, expect, it } from 'vitest'

import { describeMealPhotoUsage } from '@/lib/admin/meal-photo-usage'

describe('describeMealPhotoUsage', () => {
  it('résume dépense, réussites, erreurs et coût moyen', () => {
    expect(
      describeMealPhotoUsage({ spentUsd: 0.24, budgetUsd: 10, attempts: 200, success: 180, errors: 10 }),
    ).toEqual({
      spending: '0,24 $ / 10,00 $',
      details: '180 réussies · 5 % d’erreurs · 0,0012 $ par essai',
      nearBudget: false,
    })
  })

  it('alerte à partir de 80 % du plafond et ne divise pas par zéro', () => {
    const base = { budgetUsd: 10, attempts: 0, success: 0, errors: 0 }
    expect(describeMealPhotoUsage({ ...base, spentUsd: 7.99 }).nearBudget).toBe(false)
    expect(describeMealPhotoUsage({ ...base, spentUsd: 8 }).nearBudget).toBe(true)
    expect(describeMealPhotoUsage({ ...base, spentUsd: 0 }).details).toBe('0 réussie · 0 % d’erreurs · 0,0000 $ par essai')
  })
})
