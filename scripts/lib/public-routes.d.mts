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
export function listSitemapLastmodByPath(posts?: readonly BlogPostSummary[]): Record<string, string>
export const MARKETING_STATIC_PATHS: string[]
export function listExerciseCatalogStaticPaths(): string[]
export function listPublicPrerenderPaths(catalogSessionPaths?: readonly string[]): string[]
export function listPublicSitemapPathsAsync(): Promise<string[]>
export function listPublicPrerenderPathsAsync(): Promise<string[]>
