import { CalendarDays, Dumbbell, Folder, Pencil, Play, Snowflake, Trash2 } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { useCallback, useMemo } from 'react'

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Button } from '@/components/ui/button'
import { FrozenBadge, Pill } from '@/design-system'
import { useLongPress } from '@/hooks/useLongPress'
import type { WorkoutTemplate, ScheduledSessionRecord } from '@/lib/graphql/operations'
import { formatRelativeScheduleDate } from '@/lib/schedule/format-relative-schedule-date'
import {
  formatEmomTemplateMeta,
  getTemplateSessionLabel,
} from '@/lib/workout/template-session-label'
import {
  groupTemplatesForCatalog,
  shouldUseTemplateCatalogAccordions,
  type TemplateCatalogGroup,
} from '@/lib/workout/group-templates-catalog'
import { cn } from '@/lib/utils'

type TemplateCatalogListProps = {
  templates: WorkoutTemplate[]
  scheduledSessions: ScheduledSessionRecord[]
  nextOccurrenceByTemplateId: Map<string, string>
  frozenTemplateIds?: Set<string>
  onStart: (template: WorkoutTemplate) => void
  onFrozenTap?: (template: WorkoutTemplate) => void
  onDelete: (templateId: string) => void
  onOpenActions?: (template: WorkoutTemplate) => void
  isDeleting?: boolean
}

function GroupIcon({ kind }: { kind: TemplateCatalogGroup['kind'] }) {
  if (kind === 'schedule') {
    return <CalendarDays className="size-4 shrink-0 text-brand-accent" />
  }

  if (kind === 'folder') {
    return <Folder className="size-4 shrink-0 text-text2" />
  }

  return null
}

function TemplateCatalogRow({
  template,
  nextOccurrenceDate,
  isFrozen = false,
  onStart,
  onFrozenTap,
  onDelete,
  onOpenActions,
  isDeleting,
}: {
  template: WorkoutTemplate
  nextOccurrenceDate?: string
  isFrozen?: boolean
  onStart: (template: WorkoutTemplate) => void
  onFrozenTap?: (template: WorkoutTemplate) => void
  onDelete: (templateId: string) => void
  onOpenActions?: (template: WorkoutTemplate) => void
  isDeleting?: boolean
}) {
  const handleLongPress = useCallback(() => {
    onOpenActions?.(template)
  }, [onOpenActions, template])

  const longPressHandlers = useLongPress({
    disabled: !onOpenActions,
    onLongPress: handleLongPress,
  })

  function handleStart() {
    if (isFrozen) {
      onFrozenTap?.(template)
      return
    }

    onStart(template)
  }

  return (
    <div
      className={cn(
        'flex w-full flex-col gap-3 px-5 py-4 select-none',
        isFrozen && 'opacity-60',
        onOpenActions && 'touch-manipulation',
      )}
      {...(onOpenActions ? longPressHandlers : {})}
      aria-label={
        onOpenActions
          ? `${template.name}. Appui long pour dupliquer ou supprimer.`
          : undefined
      }
    >
      <div className="flex w-full min-w-0 items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h4 className="m-0 text-base font-bold">{template.name}</h4>
            {getTemplateSessionLabel(template.session_mode) ? (
              <Pill tone="default" className="shrink-0 text-[10px]">
                {getTemplateSessionLabel(template.session_mode)}
              </Pill>
            ) : null}
            {isFrozen ? <FrozenBadge /> : null}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-text2">
            <span className="inline-flex items-center gap-1.5">
              <Dumbbell className="size-3.5 shrink-0" strokeWidth={1.75} />
              {template.workout_template_exercises.length}{' '}
              exercice{template.workout_template_exercises.length > 1 ? 's' : ''}
            </span>
            {formatEmomTemplateMeta(
              template.session_mode,
              template.emom_total_minutes,
              template.emom_interval_seconds,
            ) ? (
              <span>
                {formatEmomTemplateMeta(
                  template.session_mode,
                  template.emom_total_minutes,
                  template.emom_interval_seconds,
                )}
              </span>
            ) : null}
          </div>
        </div>
        {nextOccurrenceDate ? (
          <Pill tone="default" className="shrink-0 text-xs font-semibold text-text2">
            <CalendarDays className="size-3.5" strokeWidth={1.75} />
            {formatRelativeScheduleDate(nextOccurrenceDate)}
          </Pill>
        ) : null}
      </div>
      <div className="flex w-full min-w-0 gap-2">
        <Button
          variant="soft"
          className={cn('min-h-12 min-w-0 flex-1 text-sm font-bold', !isFrozen && 'text-brand-accent')}
          onClick={handleStart}
        >
          {isFrozen ? (
            <>
              <Snowflake className="size-4 text-text2" aria-hidden />
              <span className="text-text2">gelé</span>
            </>
          ) : (
            <>
              <Play className="size-4" />
              Démarrer
            </>
          )}
        </Button>
        <Button
          variant="soft"
          className="min-h-12 min-w-0 flex-1 text-sm font-bold"
          disabled={isFrozen}
          asChild={!isFrozen}
        >
          {isFrozen ? (
            <>
              <Pencil className="size-4" />
              Modifier
            </>
          ) : (
            <Link to="/app/sessions/$templateId" params={{ templateId: template.id }}>
              <Pencil className="size-4" />
              Modifier
            </Link>
          )}
        </Button>
        <Button
          variant="soft"
          size="icon"
          className="size-12 shrink-0 rounded-full bg-surface2"
          aria-label={`Supprimer le modèle ${template.name}`}
          onClick={() => (isFrozen ? onFrozenTap?.(template) : onDelete(template.id))}
          disabled={isDeleting}
        >
          <Trash2 className="size-4" />
        </Button>
      </div>
    </div>
  )
}

function TemplateGroupList({
  templates,
  nextOccurrenceByTemplateId,
  frozenTemplateIds,
  onStart,
  onFrozenTap,
  onDelete,
  onOpenActions,
  isDeleting,
}: Omit<TemplateCatalogListProps, 'scheduledSessions'>) {
  return (
    <ul className="divide-y divide-line">
      {templates.map((template) => (
        <li key={template.id}>
          <TemplateCatalogRow
            template={template}
            nextOccurrenceDate={nextOccurrenceByTemplateId.get(template.id)}
            isFrozen={frozenTemplateIds?.has(template.id) ?? false}
            onStart={onStart}
            onFrozenTap={onFrozenTap}
            onDelete={onDelete}
            onOpenActions={onOpenActions}
            isDeleting={isDeleting}
          />
        </li>
      ))}
    </ul>
  )
}

export function TemplateCatalogList({
  templates,
  scheduledSessions,
  nextOccurrenceByTemplateId,
  frozenTemplateIds,
  onStart,
  onFrozenTap,
  onDelete,
  onOpenActions,
  isDeleting,
}: TemplateCatalogListProps) {
  const groups = useMemo(
    () => groupTemplatesForCatalog({ templates, scheduledSessions }),
    [templates, scheduledSessions],
  )
  const useAccordions = shouldUseTemplateCatalogAccordions(groups)
  const defaultOpenGroups = useMemo(
    () => groups.slice(0, Math.min(groups.length, 2)).map((group) => group.id),
    [groups],
  )

  if (!useAccordions) {
    return (
      <div className="border-t border-line">
        <TemplateGroupList
          templates={templates}
          nextOccurrenceByTemplateId={nextOccurrenceByTemplateId}
          frozenTemplateIds={frozenTemplateIds}
          onStart={onStart}
          onFrozenTap={onFrozenTap}
          onDelete={onDelete}
          onOpenActions={onOpenActions}
          isDeleting={isDeleting}
        />
      </div>
    )
  }

  return (
    <Accordion
      type="multiple"
      defaultValue={defaultOpenGroups}
      className="border-t border-line"
    >
      {groups.map((group) => (
        <AccordionItem key={group.id} value={group.id} className="border-line px-0">
          <AccordionTrigger
            className={cn(
              'min-h-14 px-5 py-3 hover:no-underline',
              'text-sm font-bold text-foreground',
            )}
          >
            <span className="flex min-w-0 items-center gap-2">
              <GroupIcon kind={group.kind} />
              <span className="truncate">{group.title}</span>
              <span className="text-xs font-normal text-text2">
                ({group.templates.length})
              </span>
            </span>
          </AccordionTrigger>
          <AccordionContent className="pb-0">
            <TemplateGroupList
              templates={group.templates}
              nextOccurrenceByTemplateId={nextOccurrenceByTemplateId}
              frozenTemplateIds={frozenTemplateIds}
              onStart={onStart}
              onFrozenTap={onFrozenTap}
              onDelete={onDelete}
              onOpenActions={onOpenActions}
              isDeleting={isDeleting}
            />
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  )
}
