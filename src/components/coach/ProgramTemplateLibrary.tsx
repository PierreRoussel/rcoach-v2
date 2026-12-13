import { Plus } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { CatalogSessionTemplateView } from '@/lib/catalog/session-templates'
import {
  PROGRAM_SESSION_DOT_CLASS,
  filterProgramLibraryTemplates,
  programLibraryFilterLabel,
  sessionColorToken,
  type ProgramLibraryFilter,
} from '@/lib/coach/program-builder'
import { cn } from '@/lib/utils'
import type { WorkoutTemplate } from '@/lib/graphql/operations'

type ProgramTemplateLibraryProps = {
  programName: string
  filter: ProgramLibraryFilter
  onFilterChange: (filter: ProgramLibraryFilter) => void
  templates: WorkoutTemplate[]
  assignedTemplateIds: Iterable<string>
  catalogItems: CatalogSessionTemplateView[]
  selectedDayLabel: string | null
  canAssign: boolean
  onOpenTemplate: (templateId: string) => void
  onAssignTemplate: (templateId: string) => void
  onOpenCatalog: (slug: string) => void
  onAssignCatalog: (slug: string) => void
  catalogBusySlug?: string | null
}

export function ProgramTemplateLibrary({
  programName,
  filter,
  onFilterChange,
  templates,
  assignedTemplateIds,
  catalogItems,
  selectedDayLabel,
  canAssign,
  onOpenTemplate,
  onAssignTemplate,
  onOpenCatalog,
  onAssignCatalog,
  catalogBusySlug = null,
}: ProgramTemplateLibraryProps) {
  const visibleTemplates = filterProgramLibraryTemplates(
    templates,
    filter,
    assignedTemplateIds,
  )

  return (
    <section className="space-y-3 rounded-[20px] bg-surface p-4" aria-label="Bibliothèque de séances">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-accent">
          Bibliothèque
        </p>
        <h2 className="mt-1 text-base font-bold text-text">Modèles de séance</h2>
      </div>

      <Tabs
        value={filter}
        onValueChange={(value) => onFilterChange(value as ProgramLibraryFilter)}
      >
        <TabsList className="flex h-auto w-full flex-wrap gap-1 rounded-[16px] bg-surface2 p-1">
          {(['all', 'program', 'catalog'] as const).map((id) => (
            <TabsTrigger
              key={id}
              value={id}
              className="flex-1 rounded-[12px] px-2 py-2 text-xs font-bold data-[state=active]:bg-surface data-[state=active]:text-text"
            >
              {programLibraryFilterLabel(id, programName)}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {selectedDayLabel ? (
        <p className="text-[13px] text-text2">
          Jour sélectionné : <span className="font-semibold text-text">{selectedDayLabel}</span>
        </p>
      ) : (
        <p className="text-[13px] text-text2">Sélectionnez un jour dans le calendrier.</p>
      )}

      {filter === 'catalog' ? (
        catalogItems.length === 0 ? (
          <p className="text-sm text-text2">
            Les modèles officiels RCoach arriveront ici. En attendant, utilisez vos séances.
          </p>
        ) : (
          <ul className="space-y-2">
            {catalogItems.map((item) => (
              <li key={item.slug}>
                <LibraryRow
                  title={item.title}
                  meta={item.muscleSummary || item.description}
                  token="accent"
                  canAssign={canAssign}
                  busy={catalogBusySlug === item.slug}
                  onOpen={() => onOpenCatalog(item.slug)}
                  onAssign={() => onAssignCatalog(item.slug)}
                />
              </li>
            ))}
          </ul>
        )
      ) : visibleTemplates.length === 0 ? (
        <p className="text-sm text-text2">
          {filter === 'program'
            ? 'Aucune séance n’est encore posée sur ce programme.'
            : 'Aucun modèle. Créez une séance dans l’app, puis revenez.'}
        </p>
      ) : (
        <ul className="space-y-2">
          {visibleTemplates.map((template) => (
            <li key={template.id}>
              <LibraryRow
                title={template.name}
                meta={`${template.workout_template_exercises.length} exercice(s)`}
                token={sessionColorToken(template.id)}
                canAssign={canAssign}
                onOpen={() => onOpenTemplate(template.id)}
                onAssign={() => onAssignTemplate(template.id)}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function LibraryRow({
  title,
  meta,
  token,
  canAssign,
  busy = false,
  onOpen,
  onAssign,
}: {
  title: string
  meta: string
  token: keyof typeof PROGRAM_SESSION_DOT_CLASS
  canAssign: boolean
  busy?: boolean
  onOpen: () => void
  onAssign: () => void
}) {
  return (
    <div className="flex items-center gap-2 rounded-[12px] bg-surface2 p-2">
      <button
        type="button"
        className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-[12px] px-2 text-left"
        onClick={onOpen}
      >
        <span className={cn(PROGRAM_SESSION_DOT_CLASS[token], 'size-2.5 shrink-0')} />
        <span className="min-w-0">
          <span className="block truncate text-sm font-bold text-text">{title}</span>
          <span className="block truncate text-[13px] text-text2">{meta}</span>
        </span>
      </button>
      <Button
        type="button"
        variant="soft"
        size="icon"
        className="shrink-0"
        disabled={!canAssign || busy}
        aria-label={`Ajouter ${title} au jour`}
        onClick={onAssign}
      >
        <Plus className="size-4" />
      </Button>
    </div>
  )
}
