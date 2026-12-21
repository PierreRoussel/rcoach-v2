import type { BlogPostMetaParsed } from '@/lib/seo/blog-meta'

type BlogCategory = BlogPostMetaParsed['category']

/** Thèmes du blog, dans l'ordre d'affichage : un H2 par thème sur `/blog`. */
export const BLOG_SECTIONS: ReadonlyArray<{
  category: BlogCategory
  id: string
  title: string
  description: string
}> = [
  {
    category: 'musculation',
    id: 'musculation',
    title: 'Musculation',
    description: 'Programmes, surcharge progressive, volume, échauffement et records.',
  },
  {
    category: 'nutrition',
    id: 'nutrition',
    title: 'Nutrition',
    description: 'Macros, protéines, maintien calorique et journal alimentaire.',
  },
  {
    category: 'coaching',
    id: 'coaching',
    title: 'Coaching',
    description: 'Suivi de clients à distance, bilans hebdomadaires et cadre légal.',
  },
  {
    category: 'general',
    id: 'regularite',
    title: 'Régularité et motivation',
    description: 'Habitudes, séries de jours et constance sur la durée.',
  },
]

export type BlogSection<T> = (typeof BLOG_SECTIONS)[number] & { posts: T[] }

/**
 * Regroupe les articles par thème (ordre de `BLOG_SECTIONS`), en gardant l'ordre
 * reçu dans chaque thème. Les thèmes vides sont omis.
 */
export function groupBlogPostsBySection<T extends { category: BlogCategory }>(
  posts: readonly T[],
): BlogSection<T>[] {
  return BLOG_SECTIONS.map((section) => ({
    ...section,
    posts: posts.filter((post) => post.category === section.category),
  })).filter((section) => section.posts.length > 0)
}
