import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import {
  CATALOG_DURATION_LABELS,
  CATALOG_EQUIPMENT_LABELS,
  CATALOG_FOCUS_LABELS,
  EMPTY_CATALOG_FILTERS,
  toggleValue,
  type CatalogDurationBucket,
  type CatalogFilters,
} from '@/lib/catalog/catalog-browse'
import { CATALOG_LEVEL_LABELS } from '@/lib/catalog/session-template-labels'
import type { CatalogSessionLevel } from '@/lib/catalog/session-template-types'
import type { CatalogCategoryRow } from '@/lib/graphql/operations'

export function CatalogChip({
  selected,
  onClick,
  children,
}: {
  selected: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`shrink-0 rounded-full border px-3.5 py-2 text-sm font-semibold whitespace-nowrap outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus ${
        selected ? 'border-foreground bg-foreground text-background' : 'border-border bg-surface text-text'
      }`}
    >
      {children}
    </button>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="mt-4">
      <legend className="mb-2 text-xs font-semibold tracking-[0.06em] text-text2 uppercase">{title}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  )
}

/** Feuille « Filtres » : catégorie, durée, niveau, matériel, zone ; compteur live sur le CTA. */
export function CatalogFiltersSheet({
  open,
  onOpenChange,
  filters,
  onChange,
  categories,
  resultCount,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  filters: CatalogFilters
  onChange: (filters: CatalogFilters) => void
  categories: CatalogCategoryRow[]
  resultCount: number
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[88vh] overflow-y-auto rounded-t-[24px] px-5 pb-6">
        <SheetHeader className="flex-row items-center justify-between px-0">
          <SheetTitle className="text-lg font-bold">Filtres</SheetTitle>
          <SheetDescription className="sr-only">Affiner les séances du catalogue</SheetDescription>
          <button
            type="button"
            className="mr-8 text-sm font-bold text-brand-accent"
            onClick={() => onChange({ ...EMPTY_CATALOG_FILTERS, query: filters.query })}
          >
            Réinitialiser
          </button>
        </SheetHeader>
        {categories.length > 0 ? (
          <Group title="Catégorie">
            {categories.map((category) => (
              <CatalogChip
                key={category.slug}
                selected={filters.category === category.slug}
                onClick={() =>
                  onChange({ ...filters, category: filters.category === category.slug ? null : category.slug })
                }
              >
                {category.title_fr}
              </CatalogChip>
            ))}
          </Group>
        ) : null}
        <Group title="Durée">
          {(Object.keys(CATALOG_DURATION_LABELS) as CatalogDurationBucket[]).map((bucket) => (
            <CatalogChip
              key={bucket}
              selected={filters.durations.includes(bucket)}
              onClick={() => onChange({ ...filters, durations: toggleValue(filters.durations, bucket) })}
            >
              {CATALOG_DURATION_LABELS[bucket]}
            </CatalogChip>
          ))}
        </Group>
        <Group title="Niveau">
          {(Object.keys(CATALOG_LEVEL_LABELS) as CatalogSessionLevel[]).map((level) => (
            <CatalogChip
              key={level}
              selected={filters.levels.includes(level)}
              onClick={() => onChange({ ...filters, levels: toggleValue(filters.levels, level) })}
            >
              {CATALOG_LEVEL_LABELS[level]}
            </CatalogChip>
          ))}
        </Group>
        <Group title="Matériel">
          {Object.entries(CATALOG_EQUIPMENT_LABELS).map(([value, label]) => (
            <CatalogChip
              key={value}
              selected={filters.equipment.includes(value)}
              onClick={() => onChange({ ...filters, equipment: toggleValue(filters.equipment, value) })}
            >
              {label}
            </CatalogChip>
          ))}
        </Group>
        <Group title="Zone ciblée">
          {Object.entries(CATALOG_FOCUS_LABELS).map(([value, label]) => (
            <CatalogChip
              key={value}
              selected={filters.focus.includes(value)}
              onClick={() => onChange({ ...filters, focus: toggleValue(filters.focus, value) })}
            >
              {label}
            </CatalogChip>
          ))}
        </Group>
        <Button type="button" variant="pill" className="mt-6 w-full" onClick={() => onOpenChange(false)}>
          {resultCount === 0 ? 'Aucune séance' : `Voir ${resultCount} séance${resultCount > 1 ? 's' : ''}`}
        </Button>
      </SheetContent>
    </Sheet>
  )
}
