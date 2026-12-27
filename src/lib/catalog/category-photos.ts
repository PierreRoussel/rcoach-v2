/**
 * Photos des catégories : `src/assets/catalog/<slug>.webp`, avec une variante facultative par
 * matériel `<slug>--<materiel>.webp` (ex. `musculation--halteres.webp`). Déposer le fichier suffit.
 */
const files = import.meta.glob<string>('/src/assets/catalog/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
})

const photos: Record<string, string> = Object.fromEntries(
  Object.entries(files).map(([path, url]) => [path.replace(/^.*\/|\.webp$/g, ''), url]),
)

/** Photo d'une catégorie, dans la variante qui correspond au matériel de la séance si elle existe. */
export function getCatalogCategoryPhoto(
  categorySlug: string | null | undefined,
  equipment: string[] = [],
  available: Record<string, string> = photos,
): string | null {
  if (!categorySlug) return null
  for (const value of equipment) {
    const variant = available[`${categorySlug}--${value}`]
    if (variant) return variant
  }
  return available[categorySlug] ?? null
}
