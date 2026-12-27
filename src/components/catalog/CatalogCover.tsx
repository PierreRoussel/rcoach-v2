import { lazy, Suspense, useState, type CSSProperties, type ReactNode } from 'react'

import { catalogGradient } from '@/lib/catalog/catalog-browse'
import { getCatalogMediaUrl } from '@/lib/catalog/catalog-media'
import type { CatalogCoverExercise } from '@/lib/catalog/session-templates'
import { cn } from '@/lib/utils'

// Le modèle articulé des figures est volumineux : chargé à part.
const CatalogCoverArt = lazy(() => import('@/components/catalog/CatalogCoverArt'))

type CatalogCoverProps = {
  fileId: string | null | undefined
  color: string | null | undefined
  /** Largeur demandée au stockage (redimensionnement serveur). */
  width?: number
  className?: string
  /** Assombrit le bas de l'image pour lire un texte blanc posé dessus. */
  scrim?: boolean
  /** Illustre le dégradé tant qu'aucune image n'est envoyée. */
  art?: { exercises: CatalogCoverExercise[]; categorySlug?: string | null; className?: string }
  children?: ReactNode
}

/** Visuel du catalogue : image si disponible, sinon dégradé de la couleur de catégorie. */
export function CatalogCover({ fileId, color, width = 800, className, scrim, art, children }: CatalogCoverProps) {
  const [failed, setFailed] = useState(false)
  const url = failed ? null : getCatalogMediaUrl(fileId, width)

  return (
    <div
      className={cn('relative overflow-hidden', className)}
      style={{ backgroundImage: catalogGradient(color), '--cover-color': color ?? '#397059' } as CSSProperties}
    >
      {url ? (
        <img
          src={url}
          alt=""
          loading="lazy"
          decoding="async"
          className="absolute inset-0 size-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : art ? (
        <Suspense fallback={null}>
          <CatalogCoverArt exercises={art.exercises} categorySlug={art.categorySlug} className={art.className} />
        </Suspense>
      ) : null}
      {scrim ? (
        <div
          aria-hidden
          className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent"
        />
      ) : null}
      {children ? <div className="relative h-full">{children}</div> : null}
    </div>
  )
}
