import { describe, expect, it } from 'vitest'

import { getCatalogFeature } from '@/content/marketing/features-catalog'
import {
  campaignTitle,
  getResolutionCampaign,
  initialStepValue,
  isPremiumCampaignFeature,
  sortCampaignFeatures,
  presetAnswersFromSearch,
  RESOLUTION_CAMPAIGN_SLUGS,
  sanitizeStepValue,
  validateResolutionSearch,
} from '@/lib/marketing/resolution-campaigns'

const START = new Date(2026, 11, 21)

describe('campagnes résolutions', () => {
  it.each(RESOLUTION_CAMPAIGN_SLUGS)('%s : les réponses par défaut / premières options simulent', (slug) => {
    const campaign = getResolutionCampaign(slug)
    const answers = Object.fromEntries(
      campaign.steps.map((step) => [
        step.key,
        step.kind === 'number' ? step.defaultValue : step.options[Math.min(1, step.options.length - 1)]!.value,
      ]),
    )
    const sim = campaign.simulate(answers, START)
    expect(sim).not.toBeNull()
    expect(campaign.path).toBe(`/objectif/${slug}`)
    expect(campaign.resultLead(answers)).toMatch(/dès le$/)
  })

  it('préremplit depuis l’URL du réel et borne les valeurs', () => {
    const force = getResolutionCampaign('force')
    expect(presetAnswersFromSearch(force, { kg: '20', mouvement: 'squat', utm_source: 'tiktok' })).toEqual({
      gainKg: 20,
      lift: 'squat',
    })
    expect(presetAnswersFromSearch(force, { kg: '999', mouvement: 'curl' })).toEqual({ gainKg: 60 })
  })

  it('reprend la valeur de l’URL dans le titre d’accroche', () => {
    const weight = getResolutionCampaign('perte-de-poids')
    expect(campaignTitle(weight, { lossKg: 8 })).toBe('Perdre 8 kg : en combien de temps ?')
    expect(campaignTitle(weight, {})).toBe(weight.title)
    const force = getResolutionCampaign('force')
    expect(campaignTitle(force, { gainKg: 15, lift: 'squat' })).toBe('+15 kg au squat : en combien de temps ?')
  })

  it('sanitizeStepValue arrondit au pas et refuse les choix inconnus', () => {
    const weight = getResolutionCampaign('perte-de-poids')
    const current = weight.steps.find((s) => s.key === 'currentKg')!
    expect(sanitizeStepValue(current, '81,3')).toBe(81.5)
    const pace = weight.steps.find((s) => s.key === 'pace')!
    expect(sanitizeStepValue(pace, 'extreme')).toBeUndefined()
  })

  it('initialStepValue garde la réponse existante', () => {
    const step = getResolutionCampaign('perte-de-poids').steps[0]!
    expect(initialStepValue(step, {})).toBe(5)
    expect(initialStepValue(step, { lossKg: 12 })).toBe(12)
  })

  it('validateResolutionSearch garde nombres et textes courts', () => {
    expect(validateResolutionSearch({ kg: 8, utm_source: 'x'.repeat(100), obj: { a: 1 } })).toEqual({
      kg: 8,
      utm_source: 'x'.repeat(80),
    })
  })

  it.each(RESOLUTION_CAMPAIGN_SLUGS)('%s : arguments rattachés au catalogue, gratuits en tête', (slug) => {
    const { features } = getResolutionCampaign(slug)
    for (const feature of features) {
      if (feature.catalogId) expect(getCatalogFeature(feature.catalogId), feature.catalogId).toBeDefined()
    }
    const sorted = sortCampaignFeatures(features).map(isPremiumCampaignFeature)
    expect(sorted.filter((premium) => !premium).length).toBeGreaterThanOrEqual(3)
    expect(sorted).toEqual([...sorted].sort((a, b) => Number(a) - Number(b)))
  })

  it('le coach anti-stagnation est bien marqué Premium', () => {
    const coach = getResolutionCampaign('perte-de-poids').features.find((f) => f.catalogId === 'goal-coaching')!
    expect(isPremiumCampaignFeature(coach)).toBe(true)
  })
})
