import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, Search, SlidersHorizontal, X } from 'lucide-react'
import { useDeferredValue, useMemo, useRef, useState } from 'react'

import { CatalogBannerCarousel } from '@/components/catalog/CatalogBannerCarousel'
import { CatalogCover } from '@/components/catalog/CatalogCover'
import { CatalogChip, CatalogFiltersSheet } from '@/components/catalog/CatalogFiltersSheet'
import { CatalogTemplateCard } from '@/components/catalog/CatalogTemplateCard'
import { Button } from '@/components/ui/button'
import { ListSkeleton, PageHeader, QueryErrorState } from '@/design-system'
import { useCatalogBrowse, useCatalogFavorites } from '@/hooks/useCatalogBrowse'
import {
  EMPTY_CATALOG_FILTERS,
  activeCatalogCollections,
  buildCatalogRails,
  catalogCoverEntry,
  collectionTemplates,
  countActiveCatalogFacets,
  countTemplatesByCategory,
  filterCatalogTemplates,
  formatSessionCount,
  hasActiveCatalogFilters,
  shouldFlagNewCatalogEntries,
  type CatalogFilters,
} from '@/lib/catalog/catalog-browse'
import type { CatalogSessionTemplateView } from '@/lib/catalog/session-templates'
import type { CatalogCategoryRow } from '@/lib/graphql/operations'

type CatalogSearch = { categorie?: string; collection?: string }

export const Route = createFileRoute('/app/catalogue/')({
  validateSearch: (search: Record<string, unknown>): CatalogSearch => ({
    categorie: typeof search.categorie === 'string' ? search.categorie : undefined,
    collection: typeof search.collection === 'string' ? search.collection : undefined,
  }),
  component: CatalogPage,
})

function CatalogPage() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: '/app/catalogue/' })
  const { data, isLoading, error, refetch } = useCatalogBrowse()
  const { data: favoriteSlugs = [] } = useCatalogFavorites()
  const [facets, setFacets] = useState<CatalogFilters>(EMPTY_CATALOG_FILTERS)
  const searchInputRef = useRef<HTMLInputElement | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const query = useDeferredValue(facets.query)

  const categories = useMemo(() => data?.categories ?? [], [data])
  const templates = useMemo(() => data?.templates ?? [], [data])
  const categoryBySlug = useMemo(() => new Map(categories.map((c) => [c.slug, c])), [categories])
  const filters: CatalogFilters = { ...facets, query, category: search.categorie ?? facets.category }

  const collections = useMemo(
    () => activeCatalogCollections(data?.collections ?? [], templates),
    [data, templates],
  )
  const collection = search.collection
    ? (data?.collections ?? []).find((item) => item.slug === search.collection)
    : undefined
  const category = filters.category ? categoryBySlug.get(filters.category) : undefined

  // Quelques dizaines de séances : filtrage direct, sans mémo.
  const results = filterCatalogTemplates(
    collection ? collectionTemplates(collection, templates) : templates,
    filters,
    categories,
  )

  const heroEntries = collection
    ? collectionTemplates(collection, templates)
    : templates.filter((entry) => entry.categorySlug === filters.category)
  const flagNew = shouldFlagNewCatalogEntries(templates)
  const browsing = !collection && !hasActiveCatalogFilters(filters)
  const setCategory = (slug: string | null) => {
    setFacets((current) => ({ ...current, category: null }))
    void navigate({ search: (previous) => ({ ...previous, categorie: slug ?? undefined, collection: undefined }) })
  }
  const updateFilters = (next: CatalogFilters) => {
    setFacets({ ...next, category: null })
    if (next.category !== filters.category) setCategory(next.category)
  }

  return (
    <div className="space-y-4 pb-6" data-testid="catalog-page">
      {collection || category ? (
        <SectionHero
          title={collection?.title_fr ?? category!.title_fr}
          subtitle={
            collection?.subtitle_fr ??
            category?.subtitle_fr ??
            null
          }
          count={results.length}
          color={collection?.color ?? category?.color}
          fileId={collection?.banner_file_id ?? category?.banner_file_id}
          cover={catalogCoverEntry(heroEntries)}
        />
      ) : (
        <div className="flex items-start justify-between gap-3">
          <PageHeader eyebrow="Séances RCoach" title="Catalogue" />
          <Button asChild variant="soft" size="sm">
            <Link to="/app/sessions">Mes séances</Link>
          </Button>
        </div>
      )}

      <label className="flex items-center gap-2 rounded-[14px] bg-surface px-3.5 py-3 text-text3 focus-within:outline-3 focus-within:outline-focus">
        <Search className="size-4 shrink-0" aria-hidden />
        <span className="sr-only">Rechercher une séance</span>
        <input
          ref={searchInputRef}
          type="search"
          enterKeyHint="search"
          value={facets.query}
          onChange={(event) => setFacets((current) => ({ ...current, query: event.target.value }))}
          placeholder="Rechercher une séance, un exercice, un muscle…"
          className="min-w-0 flex-1 bg-transparent text-[15px] text-text outline-none placeholder:text-text3"
        />
        {facets.query ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="-my-2.5 -mr-2 shrink-0 rounded-full text-text2"
            aria-label="Effacer la recherche"
            onClick={() => {
              setFacets((c) => ({ ...c, query: '' }))
              searchInputRef.current?.focus()
            }}
          >
            <X className="size-4" />
          </Button>
        ) : null}
      </label>

      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]" role="group" aria-label="Catégories">
        <CatalogChip selected={!filters.category && !collection} onClick={() => setCategory(null)}>
          Tout
        </CatalogChip>
        {categories.map((item) => (
          <CatalogChip key={item.slug} selected={filters.category === item.slug} onClick={() => setCategory(item.slug)}>
            {item.emoji ? `${item.emoji} ` : ''}
            {item.title_fr}
          </CatalogChip>
        ))}
        <CatalogChip selected={countActiveCatalogFacets(filters) > 0} onClick={() => setSheetOpen(true)}>
          <SlidersHorizontal className="mr-1 inline size-4" aria-hidden />
          Filtres{countActiveCatalogFacets(filters) > 0 ? ` (${countActiveCatalogFacets(filters)})` : ''}
        </CatalogChip>
      </div>

      {isLoading ? <ListSkeleton rows={4} label="Chargement du catalogue" /> : null}
      {error ? (
        <QueryErrorState
          error={error}
          fallbackMessage="Impossible de charger le catalogue."
          onRetry={() => void refetch()}
        />
      ) : null}

      {data && browsing ? (
        <CatalogHome
          templates={templates}
          categories={categories}
          categoryBySlug={categoryBySlug}
          favoriteSlugs={favoriteSlugs}
          collections={collections}
          onOpenCollection={(slug) => void navigate({ search: { collection: slug } })}
          onOpenCategory={setCategory}
        />
      ) : null}

      {data && !browsing ? (
        <section aria-label="Résultats">
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="m-0 text-lg font-extrabold">{formatSessionCount(results.length)}</h2>
            {collection ? (
              <Link to="/app/catalogue" search={{}} className="text-sm font-bold text-brand-accent">
                <ArrowLeft className="mr-1 inline size-4" />
                Tout le catalogue
              </Link>
            ) : null}
          </div>
          {results.length === 0 ? (
            <div className="rounded-[16px] bg-surface p-6 text-center">
              <p className="m-0 font-bold">Aucune séance ne correspond.</p>
              <Button
                variant="soft"
                size="sm"
                className="mt-3"
                onClick={() => {
                  setFacets(EMPTY_CATALOG_FILTERS)
                  setCategory(null)
                }}
              >
                Effacer les filtres
              </Button>
            </div>
          ) : (
            <ul className="m-0 grid list-none gap-3 p-0">
              {results.map((entry) => (
                <li key={entry.slug}>
                  <CatalogTemplateCard entry={entry} category={categoryBySlug.get(entry.categorySlug ?? '')} layout="list" flagNew={flagNew} />
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <CatalogFiltersSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        filters={filters}
        onChange={updateFilters}
        categories={categories}
        resultCount={results.length}
      />
    </div>
  )
}

function SectionHero({
  title,
  subtitle,
  count,
  color,
  fileId,
  cover,
}: {
  title: string
  subtitle: string | null
  count: number
  color: string | undefined
  fileId: string | null | undefined
  cover: CatalogSessionTemplateView | undefined
}) {
  return (
    <CatalogCover fileId={fileId} color={color} width={1600} scrim photo={cover ? { categorySlug: cover.categorySlug } : undefined} art={cover ? { exercises: cover.coverExercises, categorySlug: cover.categorySlug } : undefined} className="-mx-5 -mt-5 h-[200px] md:mx-0 md:mt-0 md:rounded-[20px]">
      <div className="flex h-full flex-col justify-between p-4 text-white md:p-6">
        <Link
          to="/app/catalogue"
          search={{}}
          aria-label="Retour au catalogue"
          className="grid size-10 place-items-center rounded-[12px] bg-black/35"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <div>
          <h1 className="m-0 text-[28px] leading-tight font-extrabold md:text-4xl">{title}</h1>
          <p className="m-0 mt-1 text-sm opacity-90">
            {[formatSessionCount(count), subtitle].filter(Boolean).join(' · ')}
          </p>
        </div>
      </div>
    </CatalogCover>
  )
}

function CatalogHome({
  templates,
  categories,
  categoryBySlug,
  favoriteSlugs,
  collections,
  onOpenCollection,
  onOpenCategory,
}: {
  templates: CatalogSessionTemplateView[]
  categories: CatalogCategoryRow[]
  categoryBySlug: Map<string, CatalogCategoryRow>
  favoriteSlugs: string[]
  collections: ReturnType<typeof activeCatalogCollections>
  onOpenCollection: (slug: string) => void
  onOpenCategory: (slug: string) => void
}) {
  const rails = buildCatalogRails(templates, { favoriteSlugs })
  const counts = countTemplatesByCategory(templates)
  const collectionCounts = new Map(collections.map((item) => [item.slug, collectionTemplates(item, templates).length]))
  const collectionCovers = new Map(
    collections.map((item) => [item.slug, catalogCoverEntry(collectionTemplates(item, templates))]),
  )
  const flagNew = shouldFlagNewCatalogEntries(templates)
  const visibleCategories = categories.filter((item) => (counts.get(item.slug) ?? 0) > 0)

  return (
    <>
      {collections.length > 0 ? (
        <CatalogBannerCarousel
          collections={collections}
          countBySlug={collectionCounts}
          coverBySlug={collectionCovers}
          onOpen={(item) => onOpenCollection(item.slug)}
        />
      ) : null}

      {rails.map((rail) => (
        <section key={rail.id} aria-labelledby={`rail-${rail.id}`}>
          <h2 id={`rail-${rail.id}`} className="m-0 mb-2.5 text-lg font-extrabold">
            {rail.title}
          </h2>
          <div className="-mx-5 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
            {rail.entries.map((entry) => (
              <CatalogTemplateCard key={entry.slug} entry={entry} category={categoryBySlug.get(entry.categorySlug ?? '')} layout="rail" flagNew={flagNew} />
            ))}
          </div>
        </section>
      ))}

      {visibleCategories.length > 0 ? (
        <section aria-labelledby="catalog-categories">
          <h2 id="catalog-categories" className="m-0 mb-2.5 text-lg font-extrabold">
            Catégories
          </h2>
          <div className="grid grid-cols-2 gap-2.5">
            {visibleCategories.map((item) => (
              <button
                key={item.slug}
                type="button"
                onClick={() => onOpenCategory(item.slug)}
                className="overflow-hidden rounded-[16px] text-left outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <CatalogCover
                  fileId={item.banner_file_id}
                  color={item.color}
                  width={480}
                  scrim
                  photo={{ categorySlug: item.slug }}
                  art={{
                    exercises: catalogCoverEntry(templates.filter((entry) => entry.categorySlug === item.slug))?.coverExercises ?? [],
                    categorySlug: item.slug,
                  }}
                  className="h-[88px]"
                >
                  <div className="p-3 text-white">
                    <p className="m-0 text-base font-extrabold">{item.title_fr}</p>
                    <p className="m-0 text-xs opacity-90">{formatSessionCount(counts.get(item.slug) ?? 0)}</p>
                  </div>
                </CatalogCover>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {rails.length === 0 && visibleCategories.length === 0 ? (
        <ul className="m-0 grid list-none gap-3 p-0">
          {templates.map((entry) => (
            <li key={entry.slug}>
              <CatalogTemplateCard entry={entry} category={undefined} layout="list" />
            </li>
          ))}
        </ul>
      ) : null}
    </>
  )
}
