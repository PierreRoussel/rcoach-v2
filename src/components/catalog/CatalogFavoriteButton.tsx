import { Heart } from 'lucide-react'

import { useCatalogFavorites, useToggleCatalogFavorite } from '@/hooks/useCatalogBrowse'
import { cn } from '@/lib/utils'

/** Cœur favori (catalogue). `tone="overlay"` pour un bouton posé sur une image. */
export function CatalogFavoriteButton({
  slug,
  title,
  tone = 'overlay',
  className,
}: {
  slug: string
  title: string
  tone?: 'overlay' | 'surface'
  className?: string
}) {
  const { data: favorites = [] } = useCatalogFavorites()
  const toggle = useToggleCatalogFavorite()
  const active = favorites.includes(slug)

  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={active ? `Retirer ${title} des favoris` : `Ajouter ${title} aux favoris`}
      className={cn(
        'grid size-10 shrink-0 place-items-center rounded-[12px] outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus',
        tone === 'overlay' ? 'bg-black/35 text-white backdrop-blur-sm' : 'bg-surface text-text',
        className,
      )}
      onClick={(event) => {
        event.preventDefault()
        event.stopPropagation()
        toggle.mutate({ slug, favorite: !active })
      }}
    >
      <Heart className={cn('size-5', active && 'fill-current text-[#e0566a]')} />
    </button>
  )
}
