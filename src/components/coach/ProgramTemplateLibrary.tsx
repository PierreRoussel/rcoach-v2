import { useDraggable } from '@dnd-kit/core'
import { ChevronDown, Plus } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { CatalogSessionTemplateView } from '@/lib/catalog/session-templates'
import { getManifestCatalogSessionTemplate } from '@/lib/catalog/session-templates-manifest'
import {
  PROGRAM_SESSION_DOT_CLASS,
  buildCatalogExercisePreviews,
  buildTemplateExercisePreviews,
  filterProgramLibraryTemplates,
  programCatalogDragId,
  programLibraryFilterLabel,
  programTemplateDragId,
  sessionColorToken,
  type ProgramExercisePreview,
  type ProgramLibraryFilter,
} from '@/lib/coach/program-builder'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import type { WorkoutTemplate } from '@/lib/graphql/operations'
import { countLabel } from '@/lib/i18n/plural'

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
  onCreateTemplate: () => void
  catalogBusySlug?: string | null
  /** Off in the mobile sheet: tap + is the only way to assign (no drop target visible). */
  dragEnabled?: boolean
  /** Rendered inside a sheet that already provides the surface and title. */
  embedded?: boolean
}

/** Libellés courts du sélecteur ; le libellé complet passe en infobulle. */
const LIBRARY_TAB_SHORT_LABELS: Record<ProgramLibraryFilter, string> = {
  all: 'Toutes',
  program: 'Programme',
  catalog: 'Catalogue',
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
  onCreateTemplate,
  catalogBusySlug = null,
  dragEnabled = true,
  embedded = false,
}: ProgramTemplateLibraryProps) {
  const visibleTemplates = filterProgramLibraryTemplates(
    templates,
    filter,
    assignedTemplateIds,
  )

  return (
    <section
      className={cn('space-y-3', !embedded && 'rounded-[20px] bg-surface p-4')}
      aria-label="Bibliothèque de séances"
    >
      <div
        className={cn(
          'flex items-start gap-3',
          embedded ? 'justify-end' : 'justify-between',
        )}
      >
        {embedded ? null : (
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-accent">
              Bibliothèque
            </p>
            <h2 className="mt-1 text-base font-bold text-text">Modèles de séance</h2>
          </div>
        )}
        <Button
          type="button"
          variant="pill"
          size="sm"
          className="w-auto shrink-0"
          onClick={onCreateTemplate}
        >
          <Plus className="size-4" />
          Créer
        </Button>
      </div>

      <Tabs
        value={filter}
        onValueChange={(value) => onFilterChange(value as ProgramLibraryFilter)}
      >
        <TabsList className="grid h-auto w-full grid-cols-3 gap-1 rounded-[14px] bg-surface2 p-1">
          {(['all', 'program', 'catalog'] as const).map((id) => {
            const label = programLibraryFilterLabel(id, programName)
            return (
              <Tooltip key={id}>
                <TooltipTrigger asChild>
                  <TabsTrigger
                    value={id}
                    aria-label={label}
                    className="min-h-9 min-w-0 rounded-[10px] px-1.5 text-[13px] font-semibold text-text2 hover:text-text data-[state=active]:bg-cta data-[state=active]:text-cta-fg"
                  >
                    <span className="block truncate">{LIBRARY_TAB_SHORT_LABELS[id]}</span>
                  </TabsTrigger>
                </TooltipTrigger>
                <TooltipContent side="bottom">{label}</TooltipContent>
              </Tooltip>
            )
          })}
        </TabsList>
      </Tabs>

      {selectedDayLabel ? (
        <p className="text-[13px] text-text2">
          Jour sélectionné :{' '}
          <span className="font-semibold text-text">{selectedDayLabel}</span>
        </p>
      ) : (
        <p className="text-[13px] text-text2">
          {dragEnabled
            ? 'Sélectionnez un jour ou glissez un modèle sur le calendrier.'
            : 'Sélectionnez un jour sur le calendrier.'}
        </p>
      )}

      {filter === 'catalog' ? (
        catalogItems.length === 0 ? (
          <p className="text-sm text-text2">
            Les modèles officiels RCoach arriveront ici. En attendant, utilisez vos séances.
          </p>
        ) : (
          <ul className="space-y-2">
            {catalogItems.map((item) => {
              const manifest = getManifestCatalogSessionTemplate(item.slug)
              const previews = manifest
                ? buildCatalogExercisePreviews(manifest.exercises)
                : []

              return (
                <li key={item.slug}>
                  <LibraryRow
                    dragId={programCatalogDragId(item.slug)}
                    title={item.title}
                    meta={item.muscleSummary || item.description}
                    token="accent"
                    canAssign={canAssign}
                    busy={catalogBusySlug === item.slug}
                    dragEnabled={dragEnabled}
                    previews={previews}
                    onOpen={() => onOpenCatalog(item.slug)}
                    onAssign={() => onAssignCatalog(item.slug)}
                  />
                </li>
              )
            })}
          </ul>
        )
      ) : visibleTemplates.length === 0 ? (
        <p className="text-sm text-text2">
          {filter === 'program'
            ? 'Aucune séance n’est encore posée sur ce programme.'
            : 'Aucun modèle. Créez-en un avec le bouton Créer.'}
        </p>
      ) : (
        <ul className="space-y-2">
          {visibleTemplates.map((template) => (
            <li key={template.id}>
              <LibraryRow
                dragId={programTemplateDragId(template.id)}
                title={template.name}
                meta={countLabel(template.workout_template_exercises.length, 'exercice')}
                token={sessionColorToken(template.id)}
                canAssign={canAssign}
                dragEnabled={dragEnabled}
                previews={buildTemplateExercisePreviews(
                  template.workout_template_exercises,
                )}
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
  dragId,
  title,
  meta,
  token,
  canAssign,
  busy = false,
  dragEnabled,
  previews,
  onOpen,
  onAssign,
}: {
  dragId: string
  title: string
  meta: string
  token: keyof typeof PROGRAM_SESSION_DOT_CLASS
  canAssign: boolean
  busy?: boolean
  dragEnabled: boolean
  previews: ProgramExercisePreview[]
  onOpen: () => void
  onAssign: () => void
}) {
  const [open, setOpen] = useState(false)
  const { listeners, setNodeRef, isDragging } = useDraggable({
    id: dragId,
    disabled: !dragEnabled,
  })
  // Clavier : Entrée ouvre le modèle (le « + » reste l'ajout accessible), pas de drag clavier.
  const pointerListeners = { ...listeners }
  delete pointerListeners.onKeyDown

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'rounded-[12px] bg-surface2 p-2',
        isDragging && 'opacity-50',
      )}
    >
      <div className="flex items-center gap-1">
        {/* L'en-tête de la tuile sert de poignée : un clic ouvre le modèle, un glisser le dépose. */}
        <button
          type="button"
          className={cn(
            'flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-[10px] px-2 text-left transition-colors',
            dragEnabled &&
              'cursor-grab touch-none hover:bg-surface hover:ring-1 hover:ring-border active:cursor-grabbing',
          )}
          title={dragEnabled ? 'Glisser sur un jour, ou cliquer pour ouvrir' : undefined}
          onClick={onOpen}
          {...(dragEnabled ? pointerListeners : {})}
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

      {previews.length > 0 ? (
        <Collapsible open={open} onOpenChange={setOpen}>
          <CollapsibleTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="mt-1 h-9 w-full justify-between px-2 text-[13px] font-semibold text-text2"
            >
              {open ? 'Masquer les exercices' : 'Voir les exercices'}
              <ChevronDown
                className={cn(
                  'size-4 transition-transform',
                  open && 'rotate-180',
                )}
              />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul className="mt-1 space-y-1.5 px-2 pb-1">
              {previews.map((preview, index) => (
                <li
                  key={`${preview.name}-${index}`}
                  className="flex items-baseline justify-between gap-3 text-[13px]"
                >
                  <span className="min-w-0 truncate text-text">{preview.name}</span>
                  <span className="shrink-0 tabular-nums text-text2">
                    {preview.sets != null
                      ? `${preview.sets} série${preview.sets > 1 ? 's' : ''}`
                      : '—'}
                  </span>
                </li>
              ))}
            </ul>
          </CollapsibleContent>
        </Collapsible>
      ) : null}
    </div>
  )
}
