type CatalogSessionEnv = Record<string, string | undefined>

type CatalogSessionLogger = { warn?: (message: string) => void }

export type CatalogSessionSlugFetchOptions = {
  env?: CatalogSessionEnv
  fetchImpl?: typeof fetch
  timeoutMs?: number
  logger?: CatalogSessionLogger
}

export type CatalogSessionSlugResolveOptions = CatalogSessionSlugFetchOptions & {
  fallback?: readonly string[]
}

export const CATALOG_SESSION_SLUGS: string[]
export const CATALOG_SESSION_PATH_PREFIX: string

export function isValidCatalogSessionSlug(value: unknown): value is string
export function mergeCatalogSessionSlugs(
  fetched: readonly unknown[] | null | undefined,
  fallback?: readonly string[],
): string[]
export function catalogSessionGraphqlEndpoint(env?: CatalogSessionEnv): string | null
export function fetchPublishedCatalogSessionSlugs(
  options?: CatalogSessionSlugFetchOptions,
): Promise<unknown[] | null>
export function resolveCatalogSessionSlugs(
  options?: CatalogSessionSlugResolveOptions,
): Promise<string[]>
export function listCatalogSessionPrerenderPaths(slugs?: readonly string[]): string[]
export function fetchCatalogSessionPrerenderPaths(
  options?: CatalogSessionSlugResolveOptions,
): Promise<string[]>
