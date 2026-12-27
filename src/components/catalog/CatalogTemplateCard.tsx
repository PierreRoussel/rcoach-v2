import { Link } from '@tanstack/react-router'
import { Clock, Lock } from 'lucide-react'

import { CatalogCover } from '@/components/catalog/CatalogCover'
import { CatalogFavoriteButton } from '@/components/catalog/CatalogFavoriteButton'
import { Pill } from '@/design-system'
import { CATALOG_EQUIPMENT_LABELS, isCatalogEntryNew } from '@/lib/catalog/catalog-browse'
import type { CatalogSessionTemplateView } from '@/lib/catalog/session-templates'
import { CATALOG_LEVEL_LABELS } from '@/lib/catalog/session-template-labels'
import type { CatalogSessionLevel } from '@/lib/catalog/session-template-types'
import type { CatalogCategoryRow } from '@/lib/graphql/operations'
import { cn } from '@/lib/utils'

type CardProps = {
  entry: CatalogSessionTemplateView
  category: CatalogCategoryRow | undefined
  layout: 'rail' | 'list'
  className?: string
  /** Affiche le badge « Nouveau » quand la séance est récente. */
  flagNew?: boolean
}

function levelLabel(level: string) {
  return CATALOG_LEVEL_LABELS[level as CatalogSessionLevel] ?? level
}

/** Badge « Premium » (cadenas) d'une séance réservée aux abonnés. */
export function CatalogPremiumBadge({ className }: { className?: string }) {
  return (
    <span
      data-testid="catalog-premium-badge"
      className={cn('inline-flex items-center gap-1 rounded-[8px] bg-foreground px-2 py-1 text-[11px] font-bold text-background', className)}
    >
      <Lock className="size-3" aria-hidden />
      Premium
    </span>
  )
}

/** Carte séance : vignette + titre + méta ; `rail` (vertical) ou `list` (horizontal). */
export function CatalogTemplateCard({ entry, category, layout, className, flagNew = true }: CardProps) {
  const isNew = flagNew && isCatalogEntryNew(entry)
  const art = { exercises: entry.coverExercises, categorySlug: entry.categorySlug }
  const meta = [entry.durationMinutes ? `${entry.durationMinutes} min` : null, levelLabel(entry.level)]
    .filter(Boolean)
    .join(' · ')

  const content =
    layout === 'rail' ? (
      <>
        <CatalogCover fileId={entry.coverFileId} color={category?.color} width={480} photo={{ categorySlug: entry.categorySlug, equipment: entry.equipment }} art={art} className="h-[120px]">
          <div className="flex items-start justify-between p-2.5">
            {category ? (
              <span className="rounded-[8px] bg-surface/90 px-2 py-1 text-[11px] font-bold text-text">
                {category.title_fr}
              </span>
            ) : (
              <span />
            )}
            <span className="flex gap-1">
              {entry.isPremium ? <CatalogPremiumBadge /> : null}
              {isNew ? (
                <span className="rounded-[8px] bg-flame px-2 py-1 text-[11px] font-bold text-white">Nouveau</span>
              ) : null}
            </span>
          </div>
        </CatalogCover>
        <div className="p-3">
          <p className="m-0 line-clamp-2 text-[15px] leading-tight font-bold">{entry.title}</p>
          <p className="m-0 mt-1 flex items-center gap-1 text-xs text-text2 tabular-nums">
            <Clock className="size-3.5" aria-hidden />
            {meta}
          </p>
        </div>
      </>
    ) : (
      <div className="flex">
        <CatalogCover
          fileId={entry.coverFileId}
          color={category?.color}
          width={320}
          art={art}
          className="min-h-[108px] w-[116px] shrink-0"
        />
        <div className="min-w-0 flex-1 p-3">
          <div className="flex items-start justify-between gap-2">
            <p className="m-0 line-clamp-2 text-[15px] leading-tight font-bold">{entry.title}</p>
            <span className="flex shrink-0 gap-1">
              {entry.isPremium ? <CatalogPremiumBadge /> : null}
              {isNew ? <Pill tone="primary">Nouveau</Pill> : null}
            </span>
          </div>
          <p className="m-0 mt-1 text-xs text-text2 tabular-nums">
            {[meta, entry.exerciseCount ? `${entry.exerciseCount} exercices` : null].filter(Boolean).join(' · ')}
          </p>
          {entry.tagline ? <p className="m-0 mt-1 line-clamp-1 text-xs text-text3">{entry.tagline}</p> : null}
          <div className="mt-2 flex flex-wrap gap-1">
            {category ? <Pill tone="default">{category.title_fr}</Pill> : null}
            {entry.equipment.slice(0, 2).map((value) => (
              <Pill key={value} tone="default">
                {CATALOG_EQUIPMENT_LABELS[value] ?? value}
              </Pill>
            ))}
          </div>
        </div>
      </div>
    )

  return (
    <div className={cn('relative', layout === 'rail' && 'w-[210px] shrink-0 snap-start', className)}>
      <Link
        to="/app/catalogue/$slug"
        params={{ slug: entry.slug }}
        aria-label={`Voir la séance : ${entry.title}`}
        className="block overflow-hidden rounded-[16px] bg-surface outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        {content}
      </Link>
      {layout === 'rail' ? (
        <CatalogFavoriteButton slug={entry.slug} title={entry.title} className="absolute right-2 bottom-[62px] size-8" />
      ) : null}
    </div>
  )
}
