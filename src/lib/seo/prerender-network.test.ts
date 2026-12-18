import { describe, expect, it, vi } from 'vitest'

import {
  createResponseCache,
  fulfillHeaders,
  isCacheableRequest,
  isReusableResponse,
  publicGraphqlOrigin,
  responseCacheKey,
  shouldBlockResourceType,
  type CachedResponse,
} from '../../../scripts/lib/prerender-network.mjs'

const ORIGIN = 'https://demo.graphql.eu-central-1.nhost.run'
const origins = new Set([ORIGIN])

function json(payload: unknown, status = 200): CachedResponse {
  return {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: Buffer.from(JSON.stringify(payload)),
  }
}

const noSleep = () => Promise.resolve()

describe('réseau du prérendu', () => {
  it('bloque polices, images et médias, pas les scripts ni les données', () => {
    expect(shouldBlockResourceType('font')).toBe(true)
    expect(shouldBlockResourceType('image')).toBe(true)
    expect(shouldBlockResourceType('media')).toBe(true)
    expect(shouldBlockResourceType('script')).toBe(false)
    expect(shouldBlockResourceType('fetch')).toBe(false)
  })

  it('déduit l’origine GraphQL publique de la config Nhost', () => {
    expect(publicGraphqlOrigin({ VITE_NHOST_SUBDOMAIN: 'demo', VITE_NHOST_REGION: 'eu-central-1' })).toBe(ORIGIN)
    expect(publicGraphqlOrigin({ VITE_NHOST_SUBDOMAIN: '', VITE_NHOST_REGION: 'eu-central-1' })).toBeNull()
    expect(publicGraphqlOrigin({})).toBeNull()
  })

  it('ne met en cache que les lectures anonymes vers une origine connue', () => {
    expect(isCacheableRequest({ method: 'POST', url: `${ORIGIN}/v1` }, origins)).toBe(true)
    expect(isCacheableRequest({ method: 'GET', url: `${ORIGIN}/v1` }, origins)).toBe(true)
    expect(isCacheableRequest({ method: 'OPTIONS', url: `${ORIGIN}/v1` }, origins)).toBe(false)
    expect(
      isCacheableRequest({ method: 'POST', url: `${ORIGIN}/v1`, headers: { Authorization: 'Bearer x' } }, origins),
    ).toBe(false)
    expect(isCacheableRequest({ method: 'POST', url: 'https://autre.example/v1' }, origins)).toBe(false)
    expect(isCacheableRequest({ method: 'GET', url: 'pas une url' }, origins)).toBe(false)
  })

  it('distingue les requêtes par méthode, URL et corps', () => {
    const a = responseCacheKey({ method: 'POST', url: `${ORIGIN}/v1`, postData: '{"variables":{"offset":0}}' })
    const b = responseCacheKey({ method: 'POST', url: `${ORIGIN}/v1`, postData: '{"variables":{"offset":200}}' })
    expect(a).not.toBe(b)
    expect(responseCacheKey({ method: 'GET', url: `${ORIGIN}/v1` })).not.toBe(
      responseCacheKey({ method: 'POST', url: `${ORIGIN}/v1` }),
    )
  })

  it('ne réutilise que les réponses 200 sans erreurs GraphQL', () => {
    expect(isReusableResponse(json({ data: { ok: true } }))).toBe(true)
    expect(isReusableResponse(json({ errors: [{ message: 'boom' }] }))).toBe(false)
    expect(isReusableResponse(json({ data: null }, 500))).toBe(false)
    expect(isReusableResponse({ status: 200, headers: { 'content-type': 'application/json' }, body: Buffer.from('{') })).toBe(
      false,
    )
    expect(isReusableResponse({ status: 200, headers: { 'content-type': 'text/plain' }, body: Buffer.from('ok') })).toBe(
      true,
    )
  })

  it('retire les en-têtes d’encodage avant de resservir un corps décodé', () => {
    expect(
      fulfillHeaders({ 'content-type': 'application/json', 'content-encoding': 'gzip', 'Content-Length': '12' }),
    ).toEqual({ 'content-type': 'application/json' })
  })
})

describe('createResponseCache', () => {
  it('sert les requêtes identiques depuis un seul appel réseau, même simultanées', async () => {
    const cache = createResponseCache({ sleep: noSleep })
    const upstream = vi.fn(async () => json({ data: { rows: [1] } }))

    const [first, second] = await Promise.all([cache.get('k', upstream), cache.get('k', upstream)])
    const third = await cache.get('k', upstream)

    expect(upstream).toHaveBeenCalledTimes(1)
    expect(first).toBe(second)
    expect(third).toBe(first)
    expect(cache.stats).toEqual({ requests: 3, upstream: 1, hits: 2, retries: 0 })
  })

  it('appelle le réseau pour chaque clé différente', async () => {
    const cache = createResponseCache({ sleep: noSleep })
    const upstream = vi.fn(async () => json({ data: {} }))
    await cache.get('a', upstream)
    await cache.get('b', upstream)
    expect(upstream).toHaveBeenCalledTimes(2)
  })

  it('réessaie une erreur réseau ou un 503 puis garde la bonne réponse', async () => {
    const sleep = vi.fn(noSleep)
    const cache = createResponseCache({ sleep, retryDelayMs: 10 })
    const upstream = vi
      .fn<() => Promise<CachedResponse>>()
      .mockRejectedValueOnce(new Error('socket hang up'))
      .mockResolvedValueOnce(json({}, 503))
      .mockResolvedValueOnce(json({ data: { ok: true } }))

    const response = await cache.get('k', upstream)

    expect(response.status).toBe(200)
    expect(upstream).toHaveBeenCalledTimes(3)
    expect(sleep).toHaveBeenNthCalledWith(1, 10)
    expect(sleep).toHaveBeenNthCalledWith(2, 20)
    expect(cache.stats.retries).toBe(2)
    await cache.get('k', upstream)
    expect(upstream).toHaveBeenCalledTimes(3)
  })

  it('rend la dernière réponse en échec sans la garder en cache', async () => {
    const cache = createResponseCache({ sleep: noSleep, maxAttempts: 2 })
    const failing = vi.fn(async () => json({ errors: [{ message: 'surcharge' }] }))

    const response = await cache.get('k', failing)
    expect(response.status).toBe(200)
    expect(failing).toHaveBeenCalledTimes(2)

    const ok = vi.fn(async () => json({ data: {} }))
    await cache.get('k', ok)
    expect(ok).toHaveBeenCalledTimes(1)
  })

  it('ne réessaie pas une réponse définitive (404)', async () => {
    const cache = createResponseCache({ sleep: noSleep })
    const notFound = vi.fn(async () => json({}, 404))
    const response = await cache.get('k', notFound)
    expect(response.status).toBe(404)
    expect(notFound).toHaveBeenCalledTimes(1)
  })

  it('propage l’erreur réseau après le dernier essai, puis repart de zéro', async () => {
    const cache = createResponseCache({ sleep: noSleep, maxAttempts: 2 })
    const down = vi.fn(async (): Promise<CachedResponse> => {
      throw new Error('ECONNRESET')
    })
    await expect(cache.get('k', down)).rejects.toThrow('ECONNRESET')
    expect(down).toHaveBeenCalledTimes(2)
    const up = vi.fn(async () => json({ data: {} }))
    await expect(cache.get('k', up)).resolves.toMatchObject({ status: 200 })
  })
})
