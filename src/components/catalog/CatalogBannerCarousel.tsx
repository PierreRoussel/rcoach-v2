import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useState } from 'react'

import { CatalogCover } from '@/components/catalog/CatalogCover'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { formatSessionCount } from '@/lib/catalog/catalog-browse'
import type { CatalogSessionTemplateView } from '@/lib/catalog/session-templates'
import type { CatalogCollectionRow } from '@/lib/graphql/operations'

const AUTO_ADVANCE_MS = 6000

/** Bannières des collections éditoriales (défilement auto, pause au survol / toucher). */
export function CatalogBannerCarousel({
  collections,
  countBySlug,
  coverBySlug,
  onOpen,
}: {
  collections: CatalogCollectionRow[]
  countBySlug: Map<string, number>
  /** Séance dont la figure illustre la bannière. */
  coverBySlug: Map<string, CatalogSessionTemplateView | undefined>
  onOpen: (collection: CatalogCollectionRow) => void
}) {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const reducedMotion = usePrefersReducedMotion()
  const count = collections.length
  const current = collections[Math.min(index, count - 1)]

  useEffect(() => {
    if (count < 2 || paused || reducedMotion) return
    const timer = window.setInterval(() => setIndex((value) => (value + 1) % count), AUTO_ADVANCE_MS)
    return () => window.clearInterval(timer)
  }, [count, paused, reducedMotion])

  if (!current) return null

  const cover = coverBySlug.get(current.slug)
  const go = (offset: number) => setIndex((value) => (value + offset + count) % count)

  return (
    <section
      aria-roledescription="carrousel"
      aria-label="Collections à la une"
      className="relative"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      <button
        type="button"
        onClick={() => onOpen(current)}
        aria-label={`Découvrir la collection : ${current.title_fr}`}
        className="block w-full rounded-[20px] text-left outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <CatalogCover
          fileId={current.banner_file_id}
          color={current.color}
          width={1600}
          scrim
          photo={cover ? { categorySlug: cover.categorySlug } : undefined}
          art={cover ? { exercises: cover.coverExercises, categorySlug: cover.categorySlug } : undefined}
          className="h-[190px] rounded-[20px] md:h-[260px]"
        >
          <div className="flex h-full flex-col justify-end p-[18px] text-white md:p-7">
            {current.kicker_fr ? (
              <p className="m-0 text-xs font-bold tracking-[0.08em] uppercase opacity-90">{current.kicker_fr}</p>
            ) : null}
            <p className="m-0 mt-1 max-w-[80%] text-2xl leading-tight font-extrabold md:text-4xl">
              {current.title_fr}
            </p>
            <p className="m-0 mt-1 max-w-[62%] text-[13px] opacity-90 md:text-sm">
              {current.subtitle_fr ?? formatSessionCount(countBySlug.get(current.slug) ?? 0)}
            </p>
            <span className="absolute right-4 bottom-4 rounded-[12px] bg-primary px-3.5 py-2 text-sm font-bold text-primary-foreground md:right-7 md:bottom-7">
              {current.cta_label_fr || 'Découvrir'}
            </span>
          </div>
        </CatalogCover>
      </button>
      {count > 1 ? (
        <>
          <div className="absolute top-4 right-4 flex gap-1.5" role="tablist" aria-label="Choisir une collection">
            {collections.map((collection, dot) => (
              <button
                key={collection.slug}
                type="button"
                role="tab"
                aria-selected={dot === index}
                aria-label={collection.title_fr}
                onClick={() => setIndex(dot)}
                className={`h-1.5 rounded-full transition-all ${dot === index ? 'w-4 bg-white' : 'w-1.5 bg-white/50'}`}
              />
            ))}
          </div>
          <button
            type="button"
            aria-label="Collection précédente"
            onClick={() => go(-1)}
            className="absolute top-1/2 left-2 hidden size-9 -translate-y-1/2 place-items-center rounded-full bg-black/35 text-white md:grid"
          >
            <ChevronLeft className="size-5" />
          </button>
          <button
            type="button"
            aria-label="Collection suivante"
            onClick={() => go(1)}
            className="absolute top-1/2 right-2 hidden size-9 -translate-y-1/2 place-items-center rounded-full bg-black/35 text-white md:grid"
          >
            <ChevronRight className="size-5" />
          </button>
        </>
      ) : null}
    </section>
  )
}
