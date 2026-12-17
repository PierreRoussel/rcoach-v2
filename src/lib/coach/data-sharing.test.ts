import { describe, expect, it } from 'vitest'

import {
  coachDataSharingLabel,
  missingSharingLabel,
  resolveCoachDataAccess,
  sharingRequestStatus,
  summarizeCoachSharing,
} from '@/lib/coach/data-sharing'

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

describe('sharingRequestStatus', () => {
  const now = new Date('2026-12-17T10:00:00Z')

  it('inutile hors relation active ou si tout est partagé', () => {
    expect(sharingRequestStatus(null, now)).toEqual({ kind: 'not_needed' })
    expect(sharingRequestStatus({ status: 'pending' }, now)).toEqual({ kind: 'not_needed' })
    expect(
      sharingRequestStatus({ status: 'active', share_body_metrics: true, share_nutrition: true }, now),
    ).toEqual({ kind: 'not_needed' })
  })

  it('disponible sans demande récente, en attente 7 jours après une demande', () => {
    expect(sharingRequestStatus({ status: 'active', share_nutrition: true }, now)).toEqual({ kind: 'available' })
    expect(
      sharingRequestStatus({ status: 'active', sharing_requested_at: '2026-12-15T10:00:00Z' }, now),
    ).toEqual({
      kind: 'pending',
      requestedAt: new Date('2026-12-15T10:00:00Z'),
      nextAt: new Date('2026-12-22T10:00:00Z'),
    })
    expect(
      sharingRequestStatus({ status: 'active', sharing_requested_at: '2026-12-09T10:00:00Z' }, now),
    ).toEqual({ kind: 'available' })
  })
})

describe('missingSharingLabel', () => {
  it('nomme les catégories masquées', () => {
    expect(missingSharingLabel({ bodyMetrics: false, nutrition: false })).toBe('poids, mensurations et nutrition')
    expect(missingSharingLabel({ bodyMetrics: false, nutrition: true })).toBe('poids et mensurations')
    expect(missingSharingLabel({ bodyMetrics: true, nutrition: false })).toBe('nutrition')
    expect(missingSharingLabel({ bodyMetrics: true, nutrition: true })).toBeNull()
  })
})

describe('summarizeCoachSharing', () => {
  it('compte les clients actifs selon leur partage', () => {
    expect(
      summarizeCoachSharing([
        { status: 'active' },
        { status: 'active', share_body_metrics: true },
        { status: 'active', share_body_metrics: true, share_nutrition: true },
        { status: 'archived', share_body_metrics: true, share_nutrition: true },
        { status: 'pending' },
      ]),
    ).toEqual({ active: 3, full: 1, partial: 1, none: 1 })
  })
})
