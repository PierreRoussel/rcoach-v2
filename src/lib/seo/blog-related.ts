type RelatedCandidate = {
  slug: string
  category: string
  publishedAt: string
  relatedSlugs?: string[]
}

/**
 * Articles « À lire aussi » : d'abord les `relatedSlugs` choisis dans le MDX
 * (dans leur ordre), puis des articles de la même catégorie, puis les plus
 * récents, sans doublon ni l'article lui-même.
 */
export function pickRelatedPosts<T extends RelatedCandidate>(
  post: RelatedCandidate,
  allPosts: readonly T[],
  limit = 3,
): T[] {
  const bySlug = new Map(allPosts.map((candidate) => [candidate.slug, candidate]))
  const picked: T[] = []
  const add = (candidate: T | undefined) => {
    if (
      candidate &&
      candidate.slug !== post.slug &&
      picked.length < limit &&
      !picked.some((entry) => entry.slug === candidate.slug)
    ) {
      picked.push(candidate)
    }
  }

  for (const slug of post.relatedSlugs ?? []) {
    add(bySlug.get(slug))
  }

  const byRecency = [...allPosts].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
  for (const candidate of byRecency) {
    if (candidate.category === post.category) add(candidate)
  }
  for (const candidate of byRecency) {
    add(candidate)
  }

  return picked
}
