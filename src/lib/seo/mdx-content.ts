import type { ZodType } from 'zod'

/**
 * Utilitaires communs aux collections MDX (blog, centre d'aide) chargées via
 * `import.meta.glob` : slug tiré du nom de fichier, méta validée par zod.
 */

/** `../../content/blog/mon-article.mdx` → `mon-article`. */
export function mdxSlugFromPath(path: string): string {
  const match = path.match(/\/([^/]+)\.mdx$/)
  if (!match?.[1]) {
    throw new Error(`Invalid MDX content path: ${path}`)
  }
  return match[1]
}

/** Valide `export const meta` d'un MDX ; message d'erreur lisible au build. */
export function parseMdxMeta<T>(schema: ZodType<T>, meta: unknown, label: string): T {
  const result = schema.safeParse(meta)
  if (!result.success) {
    const detail = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ')
    throw new Error(`Invalid ${label}: ${detail}`)
  }
  return result.data
}
