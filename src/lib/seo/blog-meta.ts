import { z } from 'zod'

export const blogCategorySchema = z.enum(['nutrition', 'musculation', 'coaching', 'general'])

export const blogPostMetaSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
  publishedAt: z.string().min(1),
  /** Date de dernière mise à jour éditoriale (AAAA-MM-JJ) : dateModified, sitemap lastmod. */
  updatedAt: z.string().min(1).optional(),
  category: blogCategorySchema,
  tags: z.array(z.string()),
  coverImage: z.string().min(1).optional(),
  readingMinutes: z.number().int().positive().optional(),
  relatedSlugs: z.array(z.string().min(1)).optional(),
  faq: z
    .array(z.object({ question: z.string().min(1), answer: z.string().min(1) }))
    .optional(),
  featuredAppScreens: z.array(z.number().int().min(0).max(3)).optional(),
})

export type BlogPostMetaParsed = z.infer<typeof blogPostMetaSchema>

export function parseBlogPostMeta(meta: unknown, slug: string): BlogPostMetaParsed {
  const result = blogPostMetaSchema.safeParse(meta)
  if (!result.success) {
    const detail = result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ')
    throw new Error(`Invalid blog meta for "${slug}": ${detail}`)
  }
  return result.data
}

const WORDS_PER_MINUTE = 200

export function estimateReadingMinutesFromMdx(mdxSource: string): number {
  const body = stripMdxExports(mdxSource)
  const words = body
    .replace(/[#>*_`[\]()]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 0)
  return Math.max(1, Math.ceil(words.length / WORDS_PER_MINUTE))
}

export function stripMdxExports(mdxSource: string): string {
  return mdxSource.replace(/^export const meta = \{[\s\S]*?\}\s*/m, '').trim()
}