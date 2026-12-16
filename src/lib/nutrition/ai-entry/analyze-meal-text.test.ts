import type { NhostClient } from '@nhost/nhost-js'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  AiMealEntryError,
  analyzeMealText,
  parseAiMealResponse,
} from '@/lib/nutrition/ai-entry/analyze-meal-text'

const nhost = { getUserSession: () => ({ accessToken: 'token' }) } as unknown as NhostClient

function mockFetch(status: number, body: unknown) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('parseAiMealResponse', () => {
  it('accepte une réponse conforme', () => {
    const response = parseAiMealResponse({
      items: [
        { label: 'riz', quantity: 150, unit: 'g', gramsEstimate: 150, searchQuery: 'riz blanc cuit', confidence: 0.9, estimatedKcal: null },
      ],
      remaining: 2,
    })
    expect(response.items[0]?.searchQuery).toBe('riz blanc cuit')
  })

  it('lève une erreur typée pour une réponse invalide', () => {
    expect(() => parseAiMealResponse({ items: [{ label: 'riz' }], remaining: 2 })).toThrow(AiMealEntryError)
    try {
      parseAiMealResponse({ nope: true })
    } catch (error) {
      expect((error as AiMealEntryError).kind).toBe('invalid')
    }
  })
})

describe('analyzeMealText', () => {
  it('refuse hors ligne sans appeler la fonction', async () => {
    const fetchMock = mockFetch(200, {})
    await expect(analyzeMealText(nhost, { text: 'riz' }, { isOnline: false })).rejects.toMatchObject({ kind: 'offline' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('traduit le 429 de quota', async () => {
    vi.stubEnv('VITE_BILLING_FUNCTION_BASE', 'https://functions.test/v1')
    mockFetch(429, { error: 'quota', remaining: 0 })
    await expect(analyzeMealText(nhost, { text: 'riz' }, { isOnline: true })).rejects.toMatchObject({
      kind: 'quota',
      message: 'Tu as utilisé tes 3 analyses du jour, reviens demain.',
    })
  })

  it('traduit une erreur serveur en indisponibilité', async () => {
    vi.stubEnv('VITE_BILLING_FUNCTION_BASE', 'https://functions.test/v1')
    mockFetch(503, { error: 'down' })
    await expect(analyzeMealText(nhost, { text: 'riz' }, { isOnline: true })).rejects.toMatchObject({
      kind: 'unavailable',
      message: 'Analyse indisponible, ajoute tes aliments manuellement.',
    })
  })

  it('envoie texte, créneau et locale', async () => {
    vi.stubEnv('VITE_BILLING_FUNCTION_BASE', 'https://functions.test/v1')
    const fetchMock = mockFetch(200, { items: [], remaining: 1 })
    await expect(analyzeMealText(nhost, { text: ' bonjour ', mealType: 'lunch' }, { isOnline: true })).resolves.toEqual({ items: [], remaining: 1 })
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://functions.test/v1/analyze-meal-text')
    expect(JSON.parse(String(init.body))).toEqual({ text: 'bonjour', mealType: 'lunch', locale: 'fr' })
  })
})
