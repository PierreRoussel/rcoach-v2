export type CachedResponse = {
  status: number
  headers: Record<string, string>
  body: Uint8Array
}

export type RequestDescription = {
  method: string
  url: string
  headers?: Record<string, string>
  postData?: string | null
}

export type ResponseCacheStats = { requests: number; upstream: number; hits: number; retries: number }

export type ResponseCache = {
  stats: ResponseCacheStats
  get(key: string, fetchUpstream: () => Promise<CachedResponse>): Promise<CachedResponse>
}

export const BLOCKED_RESOURCE_TYPES: Set<string>
export function shouldBlockResourceType(resourceType: string): boolean
export function publicGraphqlOrigin(env?: Record<string, string | undefined>): string | null
export function isCacheableRequest(request: RequestDescription, cacheableOrigins: Set<string>): boolean
export function responseCacheKey(request: RequestDescription): string
export function isReusableResponse(response: CachedResponse): boolean
export function fulfillHeaders(headers: Record<string, string>): Record<string, string>
export function createResponseCache(options?: {
  maxAttempts?: number
  retryDelayMs?: number
  sleep?: (ms: number) => Promise<void>
}): ResponseCache
export function installPrerenderNetwork(
  context: unknown,
  options: { cacheableOrigins: Set<string>; cache?: ResponseCache },
): Promise<{ cache: ResponseCache; counters: { blocked: number; passthroughExternal: number } }>
