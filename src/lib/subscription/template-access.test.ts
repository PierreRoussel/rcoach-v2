import { describe, expect, it } from 'vitest'

import {
  countOwnedTemplates,
  countTemplateUsageFromWorkouts,
  isAtFreeTemplateCap,
  resolveFreeTemplateQuota,
  rankTemplatesByUsage,
  resolveFrozenTemplateIds,
} from '@/lib/subscription/template-access'

describe('template-access', () => {
  it('ranks templates by usage with updated_at tie-break', () => {
    const usage = countTemplateUsageFromWorkouts([
      { workout_template_id: 'a' },
      { workout_template_id: 'a' },
      { workout_template_id: 'b' },
    ])

    const ranked = rankTemplatesByUsage(
      [
        { id: 'a', updated_at: '2026-01-01T00:00:00.000Z' },
        { id: 'b', updated_at: '2026-02-01T00:00:00.000Z' },
        { id: 'c', updated_at: '2026-03-01T00:00:00.000Z' },
      ],
      usage,
    )

    expect(ranked.map((entry) => entry.id)).toEqual(['a', 'b', 'c'])
  })

  it('freezes templates beyond the top six for non-premium users', () => {
    const ranked = Array.from({ length: 8 }, (_, index) => ({
      id: `t${index}`,
      usageCount: 8 - index,
      updatedAt: `2026-01-0${index + 1}T00:00:00.000Z`,
    }))

    const frozen = resolveFrozenTemplateIds(ranked, false)
    expect(frozen.size).toBe(2)
    expect(frozen.has('t6')).toBe(true)
    expect(frozen.has('t7')).toBe(true)
  })
})

describe('countOwnedTemplates', () => {
  it('additionne les bibliothèques perso et coach', () => {
    expect(countOwnedTemplates([{ id: 'a' }, { id: 'b' }], [{ id: 'c' }])).toBe(3)
  })

  it('dédoublonne quand les deux listes renvoient le même jeu', () => {
    const all = [{ id: 'a' }, { id: 'b' }]
    expect(countOwnedTemplates(all, all)).toBe(2)
  })

  it('ignore les listes pas encore chargées', () => {
    expect(countOwnedTemplates(undefined, [{ id: 'a' }])).toBe(1)
  })
})

describe('isAtFreeTemplateCap', () => {
  it('bloque à 6 modèles en offre gratuite', () => {
    expect(isAtFreeTemplateCap(5, false)).toBe(false)
    expect(isAtFreeTemplateCap(6, false)).toBe(true)
  })

  it('ne bloque jamais avec des modèles illimités', () => {
    expect(isAtFreeTemplateCap(40, true)).toBe(false)
  })
})

describe('resolveFreeTemplateQuota', () => {
  const ids = (prefix: string, count: number) =>
    Array.from({ length: count }, (_, index) => ({ id: `${prefix}${index}` }))

  it('compte les modèles coach dans le quota de l’app athlète', () => {
    const quota = resolveFreeTemplateQuota({
      personalTemplates: ids('p', 2),
      coachTemplates: ids('c', 4),
      hasUnlimitedTemplates: false,
    })
    expect(quota).toEqual({ ownedCount: 6, quotaUsed: 6, atTemplateLimit: true })
  })

  it('borne l’affichage au plafond quand des modèles sont gelés', () => {
    const quota = resolveFreeTemplateQuota({
      personalTemplates: ids('p', 8),
      hasUnlimitedTemplates: false,
    })
    expect(quota.quotaUsed).toBe(6)
    expect(quota.atTemplateLimit).toBe(true)
  })

  it('ne bloque pas tant que l’abonnement charge', () => {
    const quota = resolveFreeTemplateQuota({
      personalTemplates: ids('p', 9),
      hasUnlimitedTemplates: false,
      entitlementLoading: true,
    })
    expect(quota.atTemplateLimit).toBe(false)
  })

  it('ne bloque jamais un Premium', () => {
    const quota = resolveFreeTemplateQuota({
      personalTemplates: ids('p', 9),
      coachTemplates: ids('c', 9),
      hasUnlimitedTemplates: true,
    })
    expect(quota.atTemplateLimit).toBe(false)
  })
})
