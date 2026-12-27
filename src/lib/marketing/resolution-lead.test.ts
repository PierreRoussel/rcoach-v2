import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createEmptyProfileOnboardingForm } from '@/lib/onboarding/profile-form'
import {
  buildResolutionOAuthMetadata,
  buildResolutionSignupMetadata,
  extractUtm,
  prefillOnboardingFromLead,
  readResolutionLead,
  RESOLUTION_LEAD_TTL_MS,
  storeResolutionLead,
  type ResolutionLead,
} from '@/lib/marketing/resolution-lead'

const LEAD: ResolutionLead = {
  campaign: 'perte-de-poids',
  answers: { lossKg: 8, currentKg: 82.5, pace: 'equilibre' },
  weeks: 15,
  targetDate: '2027-04-05',
  utm: { utm_source: 'tiktok' },
  createdAt: 1_000,
}

function memoryStorage() {
  const map = new Map<string, string>()
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  }
}

describe('resolution lead', () => {
  beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()))
  afterEach(() => vi.unstubAllGlobals())

  it('extrait seulement les UTM', () => {
    expect(extractUtm({ utm_source: ' tiktok ', utm_campaign: 'resolutions', kg: '5', utm_term: '' })).toEqual({
      utm_source: 'tiktok',
      utm_campaign: 'resolutions',
    })
  })

  it('stocke puis relit le lead, expiré après 30 jours', () => {
    storeResolutionLead(LEAD)
    expect(readResolutionLead(2_000)).toEqual(LEAD)
    expect(readResolutionLead(LEAD.createdAt + RESOLUTION_LEAD_TTL_MS + 1)).toBeNull()
    expect(readResolutionLead(2_000)).toBeNull()
  })

  it('construit les métadonnées d’inscription', () => {
    expect(buildResolutionSignupMetadata(null)).toBeUndefined()
    expect(buildResolutionSignupMetadata(LEAD)).toEqual({
      acquisition: {
        campaign: 'resolution-perte-de-poids',
        utm_source: 'tiktok',
        simulation: LEAD.answers,
        simulated_weeks: 15,
        simulated_target_date: '2027-04-05',
      },
    })
  })

  it('Google : ni poids ni réponses dans les métadonnées (elles passent par l’URL OAuth)', () => {
    expect(buildResolutionOAuthMetadata(LEAD)).toEqual({
      acquisition: { campaign: 'resolution-perte-de-poids', utm_source: 'tiktok', simulated_weeks: 15 },
    })
    expect(JSON.stringify(buildResolutionOAuthMetadata(LEAD))).not.toContain('82.5')
  })

  it('préremplit le poids de l’onboarding sans écraser une valeur existante', () => {
    const empty = createEmptyProfileOnboardingForm()
    expect(prefillOnboardingFromLead(empty, LEAD).weightKg).toBe('82.5')
    expect(prefillOnboardingFromLead({ ...empty, weightKg: '70' }, LEAD).weightKg).toBe('70')
    expect(prefillOnboardingFromLead(empty, { ...LEAD, campaign: 'force' })).toBe(empty)
  })
})
