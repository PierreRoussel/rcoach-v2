/**
 * Réseau du prérendu (scripts/prerender-public-routes.mjs) : les ~900 pages
 * publiques interrogent la même RPC GraphQL publique Nhost (une fiche exercice
 * charge tout son groupe musculaire). Le script sert ces réponses depuis un
 * cache mémoire : une requête identique ne part qu'une fois vers Nhost, avec
 * quelques essais si Nhost répond mal, et le HTML figé reste le même.
 */

/** Polices et médias n'influent pas sur le HTML figé : bloqués. */
export const BLOCKED_RESOURCE_TYPES = new Set(['font', 'image', 'media'])

/** En-têtes recalculés par Playwright au `route.fulfill` (corps déjà décodé). */
const DROPPED_RESPONSE_HEADERS = new Set(['content-encoding', 'content-length', 'transfer-encoding'])

/** Statuts réessayés : surcharge ou indisponibilité passagère de Nhost. */
const RETRYABLE_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504])

export function shouldBlockResourceType(resourceType) {
  return BLOCKED_RESOURCE_TYPES.has(resourceType)
}

/** Origine GraphQL publique de l'app (`src/lib/graphql/public-request.ts`), ou `null`. */
export function publicGraphqlOrigin(env = process.env) {
  const subdomain = env.VITE_NHOST_SUBDOMAIN?.trim()
  const region = env.VITE_NHOST_REGION?.trim()
  if (!subdomain || !region) {
    return null
  }
  return `https://${subdomain}.graphql.${region}.nhost.run`
}

/**
 * Requête servie par le cache : lecture anonyme (sans `Authorization`), GET ou
 * POST, vers une origine de données publique connue.
 */
export function isCacheableRequest({ method, url, headers = {} }, cacheableOrigins) {
  if (method !== 'GET' && method !== 'POST') {
    return false
  }
  if (Object.keys(headers).some((name) => name.toLowerCase() === 'authorization')) {
    return false
  }
  let origin
  try {
    origin = new URL(url).origin
  } catch {
    return false
  }
  return cacheableOrigins.has(origin)
}

export function responseCacheKey({ method, url, postData }) {
  return `${method} ${url}\n${postData ?? ''}`
}

/** Réponse réutilisable : 200, et sans `errors` GraphQL si le corps est du JSON. */
export function isReusableResponse({ status, headers = {}, body }) {
  if (status !== 200) {
    return false
  }
  const contentType = headers['content-type'] ?? ''
  if (!contentType.includes('json')) {
    return true
  }
  try {
    const payload = JSON.parse(Buffer.from(body).toString('utf8'))
    return !(Array.isArray(payload?.errors) && payload.errors.length > 0)
  } catch {
    return false
  }
}

export function fulfillHeaders(headers) {
  return Object.fromEntries(
    Object.entries(headers).filter(([name]) => !DROPPED_RESPONSE_HEADERS.has(name.toLowerCase())),
  )
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Cache mémoire de réponses `{ status, headers, body }`. Les requêtes
 * identiques simultanées partagent un seul appel ; une réponse en échec
 * (réseau, 5xx, 429, erreurs GraphQL) n'est pas gardée et est réessayée
 * `maxAttempts` fois en tout avant d'être rendue à la page telle quelle.
 */
export function createResponseCache({ maxAttempts = 3, retryDelayMs = 1_000, sleep = wait } = {}) {
  const settled = new Map()
  const pending = new Map()
  const stats = { requests: 0, upstream: 0, hits: 0, retries: 0 }

  async function fetchWithRetries(fetchUpstream) {
    for (let attempt = 1; ; attempt += 1) {
      stats.upstream += 1
      try {
        const response = await fetchUpstream()
        const retryable = RETRYABLE_STATUSES.has(response.status) || (response.status === 200 && !isReusableResponse(response))
        if (!retryable || attempt >= maxAttempts) {
          return response
        }
      } catch (error) {
        if (attempt >= maxAttempts) {
          throw error
        }
      }
      stats.retries += 1
      await sleep(retryDelayMs * attempt)
    }
  }

  return {
    stats,
    /**
     * Réponse pour `key`, prise dans le cache ou obtenue par `fetchUpstream()`
     * (qui renvoie `{ status, headers, body }` ou lève une erreur réseau).
     */
    async get(key, fetchUpstream) {
      stats.requests += 1
      const cached = settled.get(key)
      if (cached) {
        stats.hits += 1
        return cached
      }
      const inFlight = pending.get(key)
      if (inFlight) {
        stats.hits += 1
        return inFlight
      }
      const promise = fetchWithRetries(fetchUpstream)
      pending.set(key, promise)
      try {
        const response = await promise
        if (isReusableResponse(response)) {
          settled.set(key, response)
        }
        return response
      } finally {
        pending.delete(key)
      }
    },
  }
}

/**
 * Branche le blocage des ressources inutiles et le cache des données publiques
 * sur un contexte Playwright. Renvoie les compteurs (pour le bilan du build).
 */
export async function installPrerenderNetwork(context, { cacheableOrigins, cache = createResponseCache() }) {
  const counters = { blocked: 0, passthroughExternal: 0 }
  await context.route('**/*', async (route) => {
    const request = route.request()
    if (shouldBlockResourceType(request.resourceType())) {
      counters.blocked += 1
      await route.abort()
      return
    }
    const description = {
      method: request.method(),
      url: request.url(),
      headers: request.headers(),
      postData: request.postData(),
    }
    if (!isCacheableRequest(description, cacheableOrigins)) {
      if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:|\/)/.test(description.url)) {
        counters.passthroughExternal += 1
      }
      await route.continue()
      return
    }
    let response
    try {
      // Appel porté par le contexte, pas par la page : une page fermée entre-temps
      // n'interrompt pas la réponse partagée avec les autres pages.
      response = await cache.get(responseCacheKey(description), async () => {
        const upstream = await context.request.fetch(request, { timeout: 30_000 })
        return { status: upstream.status(), headers: upstream.headers(), body: await upstream.body() }
      })
    } catch {
      // Nhost injoignable après les essais : la page voit l'échec réseau, la
      // route sera rechargée puis signalée en échec par le script.
      await route.abort('failed').catch(() => {})
      return
    }
    await route
      .fulfill({ status: response.status, headers: fulfillHeaders(response.headers), body: response.body })
      .catch(() => {})
  })
  return { cache, counters }
}
