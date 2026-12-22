import type { NhostClient } from '@nhost/nhost-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  analyzeMealPhoto,
  fetchMealPhotoQuota,
  mealPhotoRemainingLabel,
} from '@/lib/nutrition/ai-entry/analyze-meal-photo'

const nhost = { getUserSession: () => ({ accessToken: 'token' }) } as unknown as NhostClient
const free = { isPremium: false, period: 'lifetime', limit: 3, used: 3, remaining: 0, resetsAt: null } as const
const premium = { isPremium: true, period: 'month', limit: 60, used: 60, remaining: 0, resetsAt: '2027-01-01T00:00:00.000Z' } as const
const input = { image: 'abc', note: ' 200 g de riz ', mealType: 'lunch' as const }

function mockFetch(status: number, body: unknown) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

beforeEach(() => vi.stubEnv('VITE_BILLING_FUNCTION_BASE', 'https://functions.test/v1'))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('analyzeMealPhoto', () => {
  it('envoie la photo et la précision, renvoie aliments et quota', async () => {
    const fetchMock = mockFetch(200, { items: [], quota: free })
    await expect(analyzeMealPhoto(nhost, input, { isOnline: true })).resolves.toEqual({ items: [], quota: free })
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://functions.test/v1/analyze-meal-photo')
    expect(JSON.parse(String(init.body))).toEqual({ image: 'abc', note: '200 g de riz', mealType: 'lunch' })
  })

  it('hors ligne : aucun envoi', async () => {
    const fetchMock = mockFetch(200, {})
    await expect(analyzeMealPhoto(nhost, input, { isOnline: false })).rejects.toMatchObject({ kind: 'offline' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    [429, { code: 'photo_quota', quota: free }, 'Tes 3 photos offertes sont utilisées. Passe Premium pour 60 photos par mois, ou décris ton repas.'],
    [429, { code: 'photo_quota', quota: premium }, 'Tu as utilisé tes 60 photos du mois. Elles se renouvellent le 1er.'],
    [429, { code: 'photo_attempts' }, 'Trop d’essais ce mois-ci. Décris ton repas ou ajoute tes aliments manuellement.'],
    [503, { code: 'photo_budget' }, 'L’analyse photo est en pause ce mois-ci. Décris ton repas à la place.'],
    [503, { code: 'photo_disabled' }, 'Analyse indisponible, ajoute tes aliments manuellement.'],
    // Web déployé avant la fonction.
    [404, 'Not found', 'Analyse indisponible, ajoute tes aliments manuellement.'],
    [200, { items: 'non' }, 'Analyse indisponible, ajoute tes aliments manuellement.'],
  ])('%i %j', async (status, body, message) => {
    mockFetch(status, body)
    await expect(analyzeMealPhoto(nhost, input, { isOnline: true })).rejects.toMatchObject({ message })
  })
})

describe('quota', () => {
  it('lit le quota sans envoyer de photo', async () => {
    const fetchMock = mockFetch(200, { quota: { ...free, used: 1, remaining: 2 } })
    const quota = await fetchMealPhotoQuota(nhost)
    expect(mealPhotoRemainingLabel(quota)).toBe('2 photos offertes restantes')
    expect(mealPhotoRemainingLabel({ ...premium, remaining: 1 })).toBe('1 photo restante ce mois-ci')
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(JSON.parse(String(init.body))).toEqual({ action: 'quota' })
  })
})
