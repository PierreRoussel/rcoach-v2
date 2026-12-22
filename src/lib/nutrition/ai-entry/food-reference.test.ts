import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { aiMealItemSchema } from '@/lib/nutrition/ai-entry/contract'
import { FOOD_REFERENCES, findFoodReference } from '@/lib/nutrition/ai-entry/food-reference'
import expected from '@/lib/nutrition/ai-entry/food-reference.expected.json'

describe('référentiel des aliments', () => {
  it('135 clés uniques, un seul identifiant chacune, portions croissantes', () => {
    expect(FOOD_REFERENCES).toHaveLength(135)
    expect(new Set(FOOD_REFERENCES.map(({ key }) => key)).size).toBe(135)
    for (const reference of FOOD_REFERENCES) {
      expect(Boolean(reference.ciqualCode) !== Boolean(reference.catalogSlug), reference.key).toBe(true)
      const [small, normal, large] = reference.portionsG
      expect(small > 0 && small <= normal && normal <= large, reference.key).toBe(true)
    }
    const ids = FOOD_REFERENCES.map(({ ciqualCode, catalogSlug }) => ciqualCode ?? catalogSlug)
    expect(new Set(ids).size).toBe(135)
  })

  it('a une valeur attendue par clé', () => {
    expect(expected.map(({ key }) => key).sort()).toEqual(FOOD_REFERENCES.map(({ key }) => key).sort())
  })

  it('les aliments ajoutés par la migration ont les kcal attendues', () => {
    const sql = readFileSync('nhost/migrations/default/1766240000000_ai_meal_photo/up.sql', 'utf8')
    for (const slug of ['avocat', 'huile-olive', 'baguette', 'comte', 'orange', 'champignon-cuit']) {
      const reference = FOOD_REFERENCES.find(({ catalogSlug }) => catalogSlug === slug)
      const kcal = Number(sql.match(new RegExp(`\\('${slug}', '(?:[^']|'')+', (\\d+)`))?.[1])
      expect(kcal, slug).toBe(expected.find(({ key }) => key === reference?.key)?.kcal100)
    }
  })

  it('ignore une clé inconnue', () => {
    expect(findFoodReference('licorne')).toBeNull()
    expect(findFoodReference(null)).toBeNull()
  })
})

describe('compatibilité du contrat', () => {
  const legacy = { label: 'riz', quantity: 1, unit: 'portion', gramsEstimate: 150, searchQuery: 'riz', confidence: 0.9, estimatedKcal: null }

  it('accepte une réponse de l’ancienne fonction et tolère une valeur inattendue', () => {
    expect(aiMealItemSchema.parse(legacy)).toMatchObject(legacy)
    expect(aiMealItemSchema.parse({ ...legacy, portion: 'énorme', gramsSource: 'futur', kcal100Estimate: 5000 })).toMatchObject({
      ...legacy,
      portion: null,
      gramsSource: undefined,
      kcal100Estimate: null,
    })
  })

  it('les anciennes apps lisent une réponse enrichie : champs connus inchangés, nouveaux champs retirés', () => {
    const previous = aiMealItemSchema.pick({
      label: true, quantity: true, unit: true, gramsEstimate: true, searchQuery: true, confidence: true, estimatedKcal: true,
    })
    const enriched = { ...legacy, foodKey: 'riz_blanc', brand: null, gramsSource: 'portion', portion: 'normale', kcal100Estimate: null }
    expect(previous.parse(enriched)).toEqual(legacy)
  })
})
