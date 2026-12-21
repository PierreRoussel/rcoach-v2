export function listBlogSlugs(): string[]
export type BlogPostSummary = {
  slug: string
  title: string
  description: string
  publishedAt: string
  updatedAt?: string
  faq?: Array<{ question: string; answer: string }>
  /** Source MDX complète (meta + corps). */
  source: string
}
export function listBlogPosts(): BlogPostSummary[]
export type HelpAudienceName = 'coach' | 'athlete'
export const HELP_AUDIENCES: HelpAudienceName[]
export type HelpArticleSummary = {
  audience: HelpAudienceName
  slug: string
  path: string
  title: string
  description: string
  updatedAt: string
  order: number
  /** Source MDX complète (texte intégral pour llms-full.txt). */
  source: string
}
export function listHelpArticles(audience: HelpAudienceName): HelpArticleSummary[]
export function listHelpCoachArticles(): HelpArticleSummary[]
export function listHelpAthleteArticles(): HelpArticleSummary[]
export function listAllHelpArticles(): HelpArticleSummary[]
export function listHelpPaths(articles?: readonly HelpArticleSummary[]): string[]
export function listSitemapLastmodByPath(
  posts?: readonly BlogPostSummary[],
  helpArticles?: readonly HelpArticleSummary[],
): Record<string, string>
export const MARKETING_STATIC_PATHS: string[]
export function listExerciseCatalogStaticPaths(): string[]
export function listAllSitemapLastmodByPath(posts?: readonly BlogPostSummary[]): Record<string, string>
export function listPublicPrerenderPaths(catalogSessionPaths?: readonly string[]): string[]
export function listPublicSitemapPathsAsync(): Promise<string[]>
export function listPublicPrerenderPathsAsync(): Promise<string[]>
