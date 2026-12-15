import { loadEnvLocal } from './load-env-local.mjs'

/**
 * Fallback statique (build hors ligne / backend injoignable).
 * Garder aligné avec src/content/catalog/official-session-templates.ts.
 */
export const CATALOG_SESSION_SLUGS = [
  'full-body-debutant-30',
  'haut-du-corps-intermediaire-40',
]

export const CATALOG_SESSION_PATH_PREFIX = '/modeles-seance'

const DEFAULT_FETCH_TIMEOUT_MS = 8_000
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

const PUBLISHED_SLUGS_QUERY = `
  query CatalogSessionPrerenderSlugs {
    catalog_session_templates(
      where: { is_published: { _eq: true } }
      order_by: { slug: asc }
    ) {
      slug
    }
  }
`

/**
 * Tant que `is_published` n'est pas exposé au rôle `public` dans la metadata
 * déployée, Hasura refuse le `where` ci-dessus. La permission select `public`
 * filtre déjà `is_published = true` : cette requête renvoie les mêmes lignes.
 */
const PUBLISHED_SLUGS_QUERY_PERMISSION_FILTERED = `
  query CatalogSessionPrerenderSlugsFallback {
    catalog_session_templates(order_by: { slug: asc }) {
      slug
    }
  }
`

function isUnexposedIsPublishedError(message) {
  return typeof message === 'string' && message.includes("'is_published' not found")
}

export function isValidCatalogSessionSlug(value) {
  return typeof value === 'string' && SLUG_PATTERN.test(value)
}

/**
 * Fallback d'abord (ordre stable), puis les slugs publiés ; dédoublonnés,
 * entrées invalides écartées. `fetched` à `null` = fetch en échec → fallback seul.
 */
export function mergeCatalogSessionSlugs(fetched, fallback = CATALOG_SESSION_SLUGS) {
  const merged = new Set()
  for (const slug of [...fallback, ...(fetched ?? [])]) {
    const normalized = typeof slug === 'string' ? slug.trim() : slug
    if (isValidCatalogSessionSlug(normalized)) {
      merged.add(normalized)
    }
  }
  return [...merged]
}

export function catalogSessionGraphqlEndpoint(env = process.env) {
  const subdomain = env.VITE_NHOST_SUBDOMAIN?.trim()
  const region = env.VITE_NHOST_REGION?.trim() || 'eu-central-1'
  if (!subdomain) {
    return null
  }
  return `https://${subdomain}.graphql.${region}.nhost.run/v1`
}

/**
 * Slugs publiés du catalogue (rôle `public`, sans secret).
 * Ne lève jamais : renvoie `null` si l'endpoint est absent ou si la requête échoue.
 */
export async function fetchPublishedCatalogSessionSlugs({
  env = process.env,
  fetchImpl = globalThis.fetch,
  timeoutMs = DEFAULT_FETCH_TIMEOUT_MS,
  logger = console,
} = {}) {
  const endpoint = catalogSessionGraphqlEndpoint(env)
  if (!endpoint) {
    logger.warn?.('[catalog-session-slugs] VITE_NHOST_SUBDOMAIN absent : fallback statique.')
    return null
  }

  const post = async (query) => {
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
      signal: AbortSignal.timeout(timeoutMs),
    })
    return { response, payload: await response.json() }
  }

  try {
    let { response, payload } = await post(PUBLISHED_SLUGS_QUERY)
    if (isUnexposedIsPublishedError(payload?.errors?.[0]?.message)) {
      ;({ response, payload } = await post(PUBLISHED_SLUGS_QUERY_PERMISSION_FILTERED))
    }
    const rows = payload?.data?.catalog_session_templates

    if (!response.ok || payload?.errors?.length || !Array.isArray(rows)) {
      const reason = payload?.errors?.[0]?.message ?? `HTTP ${response.status}`
      logger.warn?.(`[catalog-session-slugs] Requête en échec (${reason}) : fallback statique.`)
      return null
    }

    return rows.map((row) => row?.slug)
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    logger.warn?.(`[catalog-session-slugs] Backend injoignable (${reason}) : fallback statique.`)
    return null
  }
}

export async function resolveCatalogSessionSlugs(options = {}) {
  if (!options.env) {
    loadEnvLocal()
  }
  const fetched = await fetchPublishedCatalogSessionSlugs(options)
  return mergeCatalogSessionSlugs(fetched, options.fallback)
}

export function listCatalogSessionPrerenderPaths(slugs = CATALOG_SESSION_SLUGS) {
  return slugs.map((slug) => `${CATALOG_SESSION_PATH_PREFIX}/${slug}`)
}

export async function fetchCatalogSessionPrerenderPaths(options = {}) {
  return listCatalogSessionPrerenderPaths(await resolveCatalogSessionSlugs(options))
}
