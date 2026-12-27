import { lazy, Suspense, useState, type CSSProperties, type ReactNode } from 'react'

import { catalogGradient } from '@/lib/catalog/catalog-browse'
import { getCatalogMediaUrl } from '@/lib/catalog/catalog-media'
import { getCatalogCategoryPhoto } from '@/lib/catalog/category-photos'
import type { CatalogCoverExercise } from '@/lib/catalog/session-templates'
import { cn } from '@/lib/utils'

import './CatalogCover.css'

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
  /** Photo de la catégorie, teintée de sa couleur, tant qu'aucune image n'est envoyée. */
  photo?: { categorySlug: string | null | undefined; equipment?: string[] }
  /** Illustre le dégradé tant qu'aucune image n'est envoyée. */
  art?: { exercises: CatalogCoverExercise[]; categorySlug?: string | null; className?: string }
  children?: ReactNode
}

/** Visuel du catalogue : image si disponible, sinon photo teintée ou figure sur le dégradé de la catégorie. */
export function CatalogCover({ fileId, color, width = 800, className, scrim, photo, art, children }: CatalogCoverProps) {
  const [failedUrls, setFailedUrls] = useState<string[]>([])
  const usable = (url: string | null) => (url && !failedUrls.includes(url) ? url : null)
  const uploadedUrl = usable(getCatalogMediaUrl(fileId, width))
  const photoUrl =
    !uploadedUrl && photo ? usable(getCatalogCategoryPhoto(photo.categorySlug, photo.equipment)) : null
  const url = uploadedUrl ?? photoUrl

  return (
    <div
      className={cn('relative overflow-hidden', className)}
      style={{ backgroundImage: catalogGradient(color), '--cover-color': color ?? '#397059' } as CSSProperties}
    >
      {url ? (
        <>
          <img
            key={url}
            src={url}
            alt=""
            loading="lazy"
            decoding="async"
            className={cn('absolute inset-0 size-full object-cover', photoUrl && 'object-[75%_30%]')}
            onError={() => setFailedUrls((urls) => [...urls, url])}
          />
          {photoUrl ? <div aria-hidden data-testid="catalog-cover-veil" className="catalog-cover-veil" /> : null}
        </>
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
