import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'

import { CatalogCover } from '@/components/catalog/CatalogCover'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useCatalogBrowse } from '@/hooks/useCatalogBrowse'
import { pickCatalogStackEntries } from '@/lib/catalog/catalog-browse'
import { CATALOG_LEVEL_LABELS } from '@/lib/catalog/session-template-labels'
import type { CatalogSessionLevel } from '@/lib/catalog/session-template-types'

const CATALOG_DESCRIPTION = 'Séances officielles RCoach à ajouter en un tap.'

/** Position des cartes de la pile, de la plus en arrière à celle du dessus. */
const STACK_POSITIONS = [
  'right-10 top-[30px] -rotate-9',
  'right-5 top-[18px] -rotate-2',
  'right-0 top-2 rotate-6',
]

/** « 12 séances officielles » (libellé de la maquette). */
function formatCatalogSessionCount(count: number) {
  return `${count} séance${count > 1 ? 's' : ''} officielle${count > 1 ? 's' : ''}`
}

/** Libellés courts de la maquette pour tenir sur une ligne. */
const SHORT_CATEGORY_LABELS: Record<string, string> = { Musculation: 'Muscu', 'Poids du corps': 'PDC' }
function shortCategoryLabel(title: string) {
  return SHORT_CATEGORY_LABELS[title] ?? title
}

function categoryTint(color: string | null | undefined) {
  return { backgroundColor: `color-mix(in srgb, ${color ?? 'var(--accent-fill)'} 22%, transparent)` }
}

/** Tuile « Catalogue » (page Séances) : pile de séances en aperçu, ouvre la page catalogue. */
export function CatalogTemplatesTile() {
  const { data, isLoading, error } = useCatalogBrowse()
  const templates = data?.templates ?? []

  if (!isLoading && templates.length === 0 && !error) {
    return null
  }

  const categories = data?.categories ?? []
  const categoryBySlug = new Map(categories.map((category) => [category.slug, category]))
  const stack = pickCatalogStackEntries(templates).reverse()
  const subtitle =
    templates.length > 0 ? `${formatCatalogSessionCount(templates.length)} à ajouter en un tap` : CATALOG_DESCRIPTION

  return (
    <Card className="overflow-hidden p-[18px]">
      <div className="flex min-h-[150px] gap-3.5">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5 pb-0.5">
          <h2 className="text-[17px] font-extrabold">Catalogue</h2>
          <p className="text-sm text-text2">{subtitle}</p>
          {categories.length > 0 ? (
            <div className="mt-1 mb-3 flex flex-wrap gap-1.5">
              {categories.slice(0, 4).map((category) => (
                <span
                  key={category.slug}
                  className="shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold"
                  style={categoryTint(category.color)}
                >
                  {shortCategoryLabel(category.title_fr)}
                </span>
              ))}
            </div>
          ) : null}
          <Button asChild size="sm" className="mt-auto self-start">
            <Link to="/app/catalogue" search={{}}>
              Explorer
              <ArrowRight className="size-4" />
            </Link>
          </Button>
        </div>
        {stack.length > 0 ? (
          <div className="relative w-[200px] shrink-0" aria-hidden>
            {stack.map((entry, index) => {
              const category = entry.categorySlug ? categoryBySlug.get(entry.categorySlug) : undefined
              const meta = [
                entry.durationMinutes ? `${entry.durationMinutes} min` : null,
                CATALOG_LEVEL_LABELS[entry.level as CatalogSessionLevel] ?? null,
              ]
                .filter(Boolean)
                .join(' · ')
              return (
                <CatalogCover
                  key={entry.slug}
                  fileId={entry.coverFileId ?? category?.banner_file_id}
                  color={category?.color}
                  width={320}
                  scrim
                  photo={{ categorySlug: entry.categorySlug, equipment: entry.equipment }}
                  art={{ exercises: entry.coverExercises, categorySlug: entry.categorySlug }}
                  className={`absolute h-24 w-[150px] rounded-[14px] shadow-[0_8px_20px_rgba(0,0,0,0.25)] ${STACK_POSITIONS[index + STACK_POSITIONS.length - stack.length]}`}
                >
                  <div className="absolute inset-0 flex flex-col justify-between p-2.5 text-white">
                    {category ? (
                      <span className="self-start rounded-md bg-black/25 px-1.5 py-0.5 text-[10px] font-bold">
                        {shortCategoryLabel(category.title_fr)}
                      </span>
                    ) : (
                      <span />
                    )}
                    <span className="min-w-0">
                      <span className="line-clamp-2 text-xs font-bold">{entry.title}</span>
                      {meta ? <span className="block text-[11px] font-semibold opacity-85">{meta}</span> : null}
                    </span>
                  </div>
                </CatalogCover>
              )
            })}
          </div>
        ) : null}
      </div>
    </Card>
  )
}
