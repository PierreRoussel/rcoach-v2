import { describe, expect, it, vi } from 'vitest'

import { aiMealAnalysisSchema, startOfParisDay } from '../../src/lib/nutrition/ai-entry/contract.ts'
import { handleMealText, MealTextError, parseMealTextRequest, type MealTextDeps } from './handler.ts'
import { MEAL_ANALYSIS_OUTPUT_SCHEMA } from '../_meal-analysis/prompt.ts'

const item = {
  label: 'riz',
  quantity: 150,
  unit: 'g',
  gramsEstimate: 150,
  searchQuery: 'riz blanc cuit',
  confidence: 0.9,
  estimatedKcal: 190,
}

function deps(overrides: Partial<MealTextDeps> = {}) {
  const usage: string[] = []
  const base: MealTextDeps = {
    readUserId: async () => 'user-1',
    // Réservation atomique simulée (comptage + insertion sans await intermédiaire).
    reserveUsage: async (userId, _since, limit) => {
      if (usage.length >= limit) return null
      usage.push(userId)
      return { id: `r${usage.length}`, used: usage.length - 1 }
    },
    releaseUsage: async (id) => {
      usage.splice(Number(id.slice(1)) - 1, 1)
    },
    analyze: async () => JSON.stringify({ items: [item] }),
    now: () => new Date('2026-12-16T10:00:00Z'),
  }
  return { deps: { ...base, ...overrides }, usage }
}

const request = { headers: { authorization: 'Bearer x' }, body: { text: '150 g de riz', locale: 'fr' } }

describe('parseMealTextRequest', () => {
  it('accepte un texte et ignore un créneau inconnu', () => {
    expect(parseMealTextRequest({ text: ' riz ', mealType: 'lunch' })).toEqual({ text: 'riz', mealType: 'lunch' })
    expect(parseMealTextRequest(JSON.stringify({ text: 'riz', mealType: 'brunch' })).mealType).toBeNull()
  })

  it('refuse un texte vide ou trop long', () => {
    expect(() => parseMealTextRequest({ text: '  ' })).toThrow(MealTextError)
    expect(() => parseMealTextRequest({ text: 'a'.repeat(1001) })).toThrow(/1000/)
  })
})

describe('handleMealText', () => {
  it('renvoie les aliments et consomme une analyse', async () => {
    const { deps: d, usage } = deps()
    const result = await handleMealText(d, request)
    expect(result.status).toBe(200)
    expect(result.body).toMatchObject({ items: [item], remaining: 2 })
    expect(usage).toHaveLength(1)
  })

  it('garde une clé du référentiel et remplace une clé inventée par null', async () => {
    const items = [
      { ...item, foodKey: 'riz_blanc', gramsSource: 'explicit', kcal100Estimate: 130 },
      { ...item, foodKey: 'licorne', gramsSource: 'visual', kcal100Estimate: 210 },
    ]
    const { deps: d } = deps({ analyze: async () => JSON.stringify({ items }) })
    const { body } = await handleMealText(d, request)
    expect(body.items).toMatchObject([
      { foodKey: 'riz_blanc', gramsSource: 'explicit', kcal100Estimate: null },
      { foodKey: null, gramsSource: 'portion', kcal100Estimate: 210 },
    ])
  })

  it('compte 0 aliment comme une analyse réussie', async () => {
    const { deps: d, usage } = deps({ analyze: async () => '{"items":[]}' })
    const result = await handleMealText(d, request)
    expect(result.body).toMatchObject({ items: [], remaining: 2 })
    expect(usage).toHaveLength(1)
  })

  it('rejette une sortie invalide sans consommer le quota', async () => {
    const { deps: d, usage } = deps({ analyze: async () => '{"items":[{"label":""}]}' })
    const result = await handleMealText(d, request)
    expect(result.status).toBe(502)
    expect(usage).toHaveLength(0)
  })

  it('rejette plus de 20 aliments', async () => {
    const { deps: d, usage } = deps({
      analyze: async () => JSON.stringify({ items: Array.from({ length: 21 }, () => item) }),
    })
    expect((await handleMealText(d, request)).status).toBe(502)
    expect(usage).toHaveLength(0)
  })

  it('refuse la 4e analyse du jour avec un 429', async () => {
    const { deps: d, usage } = deps()
    for (let call = 0; call < 3; call += 1) {
      expect((await handleMealText(d, request)).status).toBe(200)
    }
    const fourth = await handleMealText(d, request)
    expect(fourth.status).toBe(429)
    expect(fourth.body).toMatchObject({ remaining: 0, error: expect.stringContaining('3 analyses du jour') })
    expect(usage).toHaveLength(3)
  })

  it("compte le quota depuis minuit à Paris", async () => {
    const reserveUsage = vi.fn(async () => ({ id: 'r1', used: 0 }))
    const { deps: d } = deps({ reserveUsage })
    await handleMealText(d, request)
    expect(reserveUsage).toHaveBeenCalledWith('user-1', '2026-12-15T23:00:00.000Z', 3)
  })

  it('deux requêtes concurrentes au dernier crédit : une seule passe (P2-15)', async () => {
    const { deps: d, usage } = deps()
    for (let call = 0; call < 2; call += 1) await handleMealText(d, request)
    const results = await Promise.all([handleMealText(d, request), handleMealText(d, request)])
    expect(results.map((result) => result.status).sort()).toEqual([200, 429])
    expect(usage).toHaveLength(3)
  })

  it("n'enregistre pas d'usage quand le modèle échoue", async () => {
    const { deps: d, usage } = deps({
      analyze: async () => {
        throw new Error('timeout')
      },
    })
    const result = await handleMealText(d, request)
    expect(result.status).toBe(503)
    expect(result.body.error).toBe('Analyse indisponible, ajoute tes aliments manuellement.')
    expect(usage).toHaveLength(0)
  })

  it('refuse un appel non authentifié', async () => {
    const { deps: d } = deps({ readUserId: async () => null })
    expect((await handleMealText(d, request)).status).toBe(401)
  })
})

describe('startOfParisDay', () => {
  it("suit l'heure d'hiver et l'heure d'été", () => {
    expect(startOfParisDay(new Date('2026-12-16T10:00:00Z'))).toBe('2026-12-15T23:00:00.000Z')
    expect(startOfParisDay(new Date('2026-07-01T10:00:00Z'))).toBe('2026-06-30T22:00:00.000Z')
    // 23h30 UTC le 16 = 00h30 le 17 à Paris.
    expect(startOfParisDay(new Date('2026-12-16T23:30:00Z'))).toBe('2026-12-16T23:00:00.000Z')
  })
})

describe('MEAL_ANALYSIS_OUTPUT_SCHEMA', () => {
  it('reste aligné sur le schéma zod', () => {
    const required = MEAL_ANALYSIS_OUTPUT_SCHEMA.properties.items.items.required
    expect([...required].sort()).toEqual(Object.keys(aiMealAnalysisSchema.shape.items.element.shape).sort())
  })
})
