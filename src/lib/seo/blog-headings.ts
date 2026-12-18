import { stripMdxExports } from '@/lib/seo/blog-meta'

export type BlogHeading = {
  id: string
  title: string
}

export function slugifyBlogHeading(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

/** Extrait les titres de niveau 2 depuis le corps MDX (hors bloc `export const meta`). */
export function extractMdxH2Headings(mdxSource: string): BlogHeading[] {
  const body = stripMdxExports(mdxSource)
  const headings: BlogHeading[] = []

  for (const line of body.split('\n')) {
    const match = /^##\s+(.+)$/.exec(line.trim())
    if (!match?.[1]) continue
    const title = match[1].replace(/\*\*/g, '').replace(/`/g, '').trim()
    if (!title) continue
    headings.push({ id: slugifyBlogHeading(title), title })
  }

  return headings
}
export type BlogFaqItem = { question: string; answer: string }

/** Titre de la FAQ rendue par le layout en fin d'article (depuis `meta.faq`). */
export const BLOG_FAQ_HEADING: BlogHeading = {
  id: 'questions-frequentes',
  title: 'Questions fréquentes',
}

/** Sommaire de l'article : titres H2 du MDX, puis la FAQ si l'article en a une. */
export function blogTocHeadings(headings: BlogHeading[], faq: BlogFaqItem[] | undefined): BlogHeading[] {
  return faq && faq.length > 0 ? [...headings, BLOG_FAQ_HEADING] : headings
}
