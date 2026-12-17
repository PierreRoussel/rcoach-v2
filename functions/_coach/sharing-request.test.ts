import { describe, expect, it } from 'vitest'

import {
  SHARING_REQUEST_COOLDOWN_MS,
  buildSharingRequestEmail,
  sharingRequestDecision,
  type SharingRequestLink,
} from './sharing-request'

const NOW = Date.parse('2026-12-17T10:00:00Z')

function link(partial: Partial<SharingRequestLink> = {}): SharingRequestLink {
  return {
    coach_id: 'coach',
    athlete_id: 'athlete',
    status: 'active',
    share_body_metrics: false,
    share_nutrition: false,
    sharing_requested_at: null,
    ...partial,
  }
}

describe('sharingRequestDecision', () => {
  it('autorise le coach d’une relation active qui ne partage pas tout', () => {
    expect(sharingRequestDecision(link(), 'coach', NOW)).toEqual({ ok: true })
    expect(sharingRequestDecision(link({ share_body_metrics: true }), 'coach', NOW)).toEqual({ ok: true })
  })

  it('refuse un autre coach, une relation inactive ou sans athlète', () => {
    expect(sharingRequestDecision(link(), 'other', NOW)).toMatchObject({ ok: false, status: 404 })
    expect(sharingRequestDecision(link({ status: 'archived' }), 'coach', NOW)).toMatchObject({ status: 404 })
    expect(sharingRequestDecision(link({ athlete_id: null }), 'coach', NOW)).toMatchObject({ status: 404 })
    expect(sharingRequestDecision(null, 'coach', NOW)).toMatchObject({ status: 404 })
  })

  it('refuse si tout est déjà partagé', () => {
    expect(
      sharingRequestDecision(link({ share_body_metrics: true, share_nutrition: true }), 'coach', NOW),
    ).toMatchObject({ ok: false, status: 409 })
  })

  it('une demande par semaine au plus', () => {
    const recent = new Date(NOW - SHARING_REQUEST_COOLDOWN_MS + 60_000).toISOString()
    const old = new Date(NOW - SHARING_REQUEST_COOLDOWN_MS - 60_000).toISOString()
    expect(sharingRequestDecision(link({ sharing_requested_at: recent }), 'coach', NOW)).toMatchObject({
      ok: false,
      status: 429,
    })
    expect(sharingRequestDecision(link({ sharing_requested_at: old }), 'coach', NOW)).toEqual({ ok: true })
  })
})

describe('buildSharingRequestEmail', () => {
  it('nomme le coach, renvoie vers le profil et échappe le HTML', () => {
    const email = buildSharingRequestEmail({ coachName: 'Léa <b>', appOrigin: 'https://rcoach.fr' })
    expect(email.subject).toBe('Léa <b> aimerait suivre vos mesures et votre nutrition')
    expect(email.text).toContain('https://rcoach.fr/app/profile')
    expect(email.text).toContain('retirer ce partage à tout moment')
    expect(email.html).toContain('Léa &lt;b&gt;')
    expect(email.html).not.toContain('<b>')
  })

  it('a un nom par défaut', () => {
    expect(buildSharingRequestEmail({ coachName: ' ', appOrigin: 'https://x' }).subject).toMatch(/^Votre coach/)
  })
})
