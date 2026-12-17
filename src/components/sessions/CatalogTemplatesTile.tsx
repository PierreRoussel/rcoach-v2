import { Link } from '@tanstack/react-router'
import { LibraryBig } from 'lucide-react'

import { CatalogCover } from '@/components/catalog/CatalogCover'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useCatalogBrowse } from '@/hooks/useCatalogBrowse'
import { formatCatalogTemplateCount } from '@/lib/catalog/session-template-labels'

const CATALOG_DESCRIPTION = 'Séances officielles RCoach à ajouter en un tap.'

/** Tuile « Catalogue » (page Séances) : aperçu des catégories, ouvre la page catalogue. */
export function CatalogTemplatesTile() {
  const { data, isLoading, error } = useCatalogBrowse()
  const templates = data?.templates ?? []

  if (!isLoading && templates.length === 0 && !error) {
    return null
  }

  const preview = (data?.categories ?? []).slice(0, 4)

  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-base font-bold">Catalogue</h2>
          <p className="text-sm text-text2">
            {templates.length > 0 ? formatCatalogTemplateCount(templates.length) : CATALOG_DESCRIPTION}
          </p>
        </div>
        <Button asChild variant="soft" size="sm" className="shrink-0">
          <Link to="/app/catalogue" search={{}}>
            <LibraryBig className="size-4" />
            Ouvrir
          </Link>
        </Button>
      </div>
      {preview.length > 0 ? (
        <div className="mt-3 grid grid-cols-4 gap-2" aria-hidden>
          {preview.map((category) => (
            <CatalogCover
              key={category.slug}
              fileId={category.banner_file_id}
              color={category.color}
              width={240}
              scrim
              className="h-14 rounded-[10px]"
            >
              <span className="absolute bottom-1.5 left-2 text-[11px] font-bold text-white">{category.title_fr}</span>
            </CatalogCover>
          ))}
        </div>
      ) : null}
    </Card>
  )
}
