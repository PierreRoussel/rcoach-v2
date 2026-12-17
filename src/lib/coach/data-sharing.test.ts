import { describe, expect, it } from 'vitest'

import { coachDataSharingLabel, resolveCoachDataAccess } from '@/lib/coach/data-sharing'

describe('resolveCoachDataAccess', () => {
  it('rien par défaut, même pour une relation active', () => {
    expect(resolveCoachDataAccess({ status: 'active' }, false)).toEqual({ bodyMetrics: false, nutrition: false })
    expect(resolveCoachDataAccess(null, false)).toEqual({ bodyMetrics: false, nutrition: false })
  })

  it("suit l'opt-in de l'athlète, seulement en relation active", () => {
    expect(
      resolveCoachDataAccess({ status: 'active', share_body_metrics: true, share_nutrition: false }, false),
    ).toEqual({ bodyMetrics: true, nutrition: false })
    expect(
      resolveCoachDataAccess({ status: 'archived', share_body_metrics: true, share_nutrition: true }, false),
    ).toEqual({ bodyMetrics: false, nutrition: false })
  })

  it('le coach voit toujours son propre profil sportif', () => {
    expect(resolveCoachDataAccess(null, true)).toEqual({ bodyMetrics: true, nutrition: true })
  })
})

describe('coachDataSharingLabel', () => {
  it('résume le partage pour la liste des clients', () => {
    expect(coachDataSharingLabel({ status: 'active' })).toBe('Santé non partagée')
    expect(coachDataSharingLabel({ status: 'active', share_body_metrics: true })).toBe('Corps partagé')
    expect(coachDataSharingLabel({ status: 'active', share_nutrition: true })).toBe('Nutrition partagée')
    expect(coachDataSharingLabel({ status: 'active', share_body_metrics: true, share_nutrition: true })).toBe(
      'Corps + nutrition partagés',
    )
    expect(coachDataSharingLabel({ status: 'pending', share_nutrition: true })).toBeNull()
  })
})
