export const CLOUDFLARE_ROUTES_MAX_RULES: number
export const PRERENDER_DIR_WILDCARDS: string[]
export function buildSitemapXml(
  siteUrl: string,
  paths?: readonly string[],
  lastmodByPath?: Readonly<Record<string, string>>,
): string
export function buildLlmsTxt(
  baseText: string,
  siteUrl: string,
  posts: ReadonlyArray<{ slug: string; title: string; description: string; publishedAt: string }>,
): string
export function prerenderOutputRelativePath(routePath: string): string
export function isNoIndexHtml(html: string): boolean
export function appendLlmsHelpSection(
  text: string,
  siteUrl: string,
  articles: ReadonlyArray<{ path: string; title: string; description: string }>,
  audience?: 'coach' | 'athlete',
): string
export const LLMS_HELP_SECTIONS: Record<'coach' | 'athlete', { heading: string; intro: string }>
export function appendLlmsFullHelpText(
  llmsFullText: string,
  siteUrl: string,
  articles: ReadonlyArray<{
    path: string
    title: string
    description: string
    updatedAt: string
    source: string
  }>,
): string
export function checkPrerenderedHtml(routePath: string, html: string): string[]
export function isCoveredByPrerenderWildcard(routePath: string): boolean
export function isPrerenderWildcardHub(routePath: string): boolean
export function buildCloudflareRoutesJson(paths?: readonly string[]): {
  version: number
  include: string[]
  exclude: string[]
}
export function removeSitemapPaths(sitemapXml: string, siteUrl: string, paths: readonly string[]): string
export function mdxBodyToMarkdown(mdxSource: string): string
export function buildLlmsFullTxt(
  llmsText: string,
  siteUrl: string,
  posts: ReadonlyArray<{
    slug: string
    title: string
    description: string
    publishedAt: string
    updatedAt?: string
    body: string
    faq?: ReadonlyArray<{ question: string; answer: string }>
  }>,
): string
export const LLMS_FULL_CALCULATORS_HEADING: string
export function appendLlmsFullCalculatorText(
  llmsFullText: string,
  siteUrl: string,
  pages: ReadonlyArray<{
    path: string
    title: string
    description: string
    markdown: string
    faq?: ReadonlyArray<{ question: string; answer: string }>
  }>,
): string
