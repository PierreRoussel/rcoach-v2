export const CLOUDFLARE_ROUTES_MAX_RULES: number
export const PRERENDER_DIR_WILDCARDS: string[]
export function buildSitemapXml(siteUrl: string, paths?: readonly string[]): string
export function isCoveredByPrerenderWildcard(routePath: string): boolean
export function isPrerenderWildcardHub(routePath: string): boolean
export function buildCloudflareRoutesJson(paths?: readonly string[]): {
  version: number
  include: string[]
  exclude: string[]
}
