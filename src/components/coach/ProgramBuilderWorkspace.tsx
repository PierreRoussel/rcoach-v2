import {
  DndContext,
  DragOverlay,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { format, parseISO } from 'date-fns'
import { fr } from 'date-fns/locale'
import { useMemo, useState } from 'react'

import { ProgramBuilderSheet } from '@/components/coach/ProgramBuilderSheet'
import { ProgramCreateTemplateDialog } from '@/components/coach/ProgramCreateTemplateDialog'
import { ProgramDayDetail } from '@/components/coach/ProgramDayDetail'
import { ProgramMultiMonthCalendar } from '@/components/coach/ProgramMultiMonthCalendar'
import { ProgramSessionEditorPanel } from '@/components/coach/ProgramSessionEditorPanel'
import { ProgramTemplateLibrary } from '@/components/coach/ProgramTemplateLibrary'
import { BREAKPOINT_QUERIES, useMediaQuery } from '@/hooks/useMediaQuery'
import type { CatalogSessionTemplateView } from '@/lib/catalog/session-templates'
import {
  buildProgramSessionDots,
  expandRecurrenceSlots,
  isDateInProgramRange,
  parseProgramBuilderDragId,
  parseProgramDayDropId,
  scheduledDateForSession,
  sessionSlotFromDate,
  sessionsOnDate,
  type ProgramLibraryFilter,
  type ProgramRecurrenceIntervalWeeks,
  type ProgramSessionRecord,
} from '@/lib/coach/program-builder'
import {
  prepareForSortableDrag,
  useSortableSensors,
  wrapSortableDragEnd,
} from '@/lib/dnd/interaction'
import { toProgramDayIso } from '@/lib/coach/program-session-import'
import type { ExercisePickerReturnTo } from '@/lib/workout/exercise-picker-session'
import type { CalendarMarkers } from '@/lib/schedule/calendar-markers'
import type { WorkoutTemplate } from '@/lib/graphql/operations'

type ProgramBuilderWorkspaceProps = {
  programName: string
  startDate: string
  durationWeeks: number
  sessions: ProgramSessionRecord[]
  templates: WorkoutTemplate[]
  catalogItems: CatalogSessionTemplateView[]
  pickerReturnTo: ExercisePickerReturnTo
  initialEditTemplateId?: string
  /** Jour sélectionné à l'ouverture (retour d'import). */
  initialSelectedDate?: Date
  /** Programme enregistré : lance l'import de séance pour le jour (`yyyy-MM-dd`). */
  onImportSession?: (dayIso: string) => void
  catalogBusySlug?: string | null
  onAssign: (
    weekIndex: number,
    dayOfWeek: number,
    templateId: string,
  ) => void | Promise<unknown>
  onRemove: (sessionId: string) => void
  onChangeTime: (
    sessionId: string,
    timeLocal: string | null,
  ) => void | Promise<unknown>
  onImportCatalog: (slug: string) => Promise<string>
  /** After a workout template is deleted from the editor menu. */
  onTemplateDeleted?: (templateId: string) => void
}

function parseStartDate(startDate: string): Date {
  const parsed = parseISO(`${startDate}T12:00:00`)
  if (Number.isNaN(parsed.getTime())) {
    return new Date()
  }
  return parsed
}

function hasSessionAt(
  sessions: ProgramSessionRecord[],
  weekIndex: number,
  dayOfWeek: number,
  templateId: string,
) {
  return sessions.some(
    (session) =>
      session.week_index === weekIndex &&
      session.day_of_week === dayOfWeek &&
      session.workout_template_id === templateId,
  )
}

export function ProgramBuilderWorkspace({
  programName,
  startDate,
  durationWeeks,
  sessions,
  templates,
  catalogItems,
  pickerReturnTo,
  initialEditTemplateId,
  initialSelectedDate,
  onImportSession,
  catalogBusySlug = null,
  onAssign,
  onRemove,
  onChangeTime,
  onImportCatalog,
  onTemplateDeleted,
}: ProgramBuilderWorkspaceProps) {
  const sensors = useSortableSensors()
  /** Two panes from `lg`; below, one panel at a time with sheets (rule 31). */
  const isWide = useMediaQuery(BREAKPOINT_QUERIES.lg)
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [filter, setFilter] = useState<ProgramLibraryFilter>('all')
  const [selected, setSelected] = useState<Date>(
    () => initialSelectedDate ?? parseStartDate(startDate),
  )
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(
    initialEditTemplateId ?? null,
  )
  const [createOpen, setCreateOpen] = useState(false)
  const [addRecurrence, setAddRecurrence] =
    useState<ProgramRecurrenceIntervalWeeks | null>(null)
  const [activeDragLabel, setActiveDragLabel] = useState<string | null>(null)

  const sessionDots = useMemo(
    () => buildProgramSessionDots(sessions, startDate),
    [sessions, startDate],
  )

  const markers = useMemo(() => {
    const next: CalendarMarkers = new Map()
    for (const dateKey of sessionDots.keys()) {
      next.set(dateKey, {
        date: dateKey,
        kinds: new Set(['planned']),
        workouts: [],
        planned: [],
      })
    }
    return next
  }, [sessionDots])

  const inRange = isDateInProgramRange(startDate, durationWeeks, selected)
  const daySessions = sessionsOnDate(sessions, startDate, selected)
  const assignedTemplateIds = sessions.map((session) => session.workout_template_id)
  const selectedDayLabel = format(selected, 'EEEE d MMMM', { locale: fr })
  const canAssign = inRange

  async function assignTemplateToDate(templateId: string, date: Date) {
    const slots =
      addRecurrence != null
        ? expandRecurrenceSlots({
            startDateIso: startDate,
            durationWeeks,
            anchorDate: date,
            intervalWeeks: addRecurrence,
          })
        : (() => {
            const slot = sessionSlotFromDate(startDate, date)
            return slot
              ? [
                  {
                    weekIndex: slot.weekIndex,
                    dayOfWeek: slot.dayOfWeek,
                    date,
                  },
                ]
              : []
          })()

    const pending = new Set<string>()
    for (const slot of slots) {
      const key = `${slot.weekIndex}:${slot.dayOfWeek}:${templateId}`
      if (
        pending.has(key) ||
        hasSessionAt(sessions, slot.weekIndex, slot.dayOfWeek, templateId)
      ) {
        continue
      }

      pending.add(key)
      await onAssign(slot.weekIndex, slot.dayOfWeek, templateId)
    }
  }

  async function assignTemplate(templateId: string) {
    if (!canAssign) {
      return
    }

    setLibraryOpen(false)
    await assignTemplateToDate(templateId, selected)
  }

  function openEditor(templateId: string) {
    setLibraryOpen(false)
    setEditingTemplateId(templateId)
  }

  async function handleCatalog(slug: string, assign: boolean, date = selected) {
    setLibraryOpen(false)
    const templateId = await onImportCatalog(slug)
    if (assign) {
      await assignTemplateToDate(templateId, date)
      return
    }

    setEditingTemplateId(templateId)
    setFilter('all')
  }

  async function handleExtendRecurrence(
    session: ProgramSessionRecord,
    intervalWeeks: ProgramRecurrenceIntervalWeeks,
  ) {
    const sessionDate = scheduledDateForSession(
      startDate,
      session.week_index,
      session.day_of_week,
    )
    if (!sessionDate) {
      return
    }

    const expanded = expandRecurrenceSlots({
      startDateIso: startDate,
      durationWeeks,
      anchorDate: sessionDate,
      intervalWeeks,
    })

    const pending = new Set<string>()
    for (const slot of expanded) {
      const key = `${slot.weekIndex}:${slot.dayOfWeek}:${session.workout_template_id}`
      if (
        pending.has(key) ||
        hasSessionAt(
          sessions,
          slot.weekIndex,
          slot.dayOfWeek,
          session.workout_template_id,
        )
      ) {
        continue
      }

      pending.add(key)
      await onAssign(
        slot.weekIndex,
        slot.dayOfWeek,
        session.workout_template_id,
      )
    }
  }

  function handleDragStart(event: DragStartEvent) {
    prepareForSortableDrag()
    const drag = parseProgramBuilderDragId(event.active.id)
    if (!drag) {
      setActiveDragLabel(null)
      return
    }

    if (drag.kind === 'template') {
      const template = templates.find((item) => item.id === drag.templateId)
      setActiveDragLabel(template?.name ?? 'Séance')
      return
    }

    const catalog = catalogItems.find((item) => item.slug === drag.slug)
    setActiveDragLabel(catalog?.title ?? 'Catalogue')
  }

  const handleDragEnd = wrapSortableDragEnd((event: DragEndEvent) => {
    setActiveDragLabel(null)
    const drag = parseProgramBuilderDragId(event.active.id)
    const dateKey = event.over ? parseProgramDayDropId(event.over.id) : null
    if (!drag || !dateKey) {
      return
    }

    const date = parseISO(`${dateKey}T12:00:00`)
    if (Number.isNaN(date.getTime())) {
      return
    }

    if (!isDateInProgramRange(startDate, durationWeeks, date)) {
      return
    }

    setSelected(date)

    if (drag.kind === 'template') {
      void assignTemplateToDate(drag.templateId, date)
      return
    }

    void handleCatalog(drag.slug, true, date)
  })

  const editorPanel = editingTemplateId ? (
    <ProgramSessionEditorPanel
      templateId={editingTemplateId}
      pickerReturnTo={{
        ...pickerReturnTo,
        search: {
          ...pickerReturnTo.search,
          editTemplate: editingTemplateId,
        },
      }}
      onClose={() => setEditingTemplateId(null)}
      onDuplicated={(templateId) => setEditingTemplateId(templateId)}
      onDeleted={(templateId) => {
        onTemplateDeleted?.(templateId)
        setEditingTemplateId(null)
      }}
    />
  ) : null

  function renderLibrary(inSheet: boolean) {
    return (
      <ProgramTemplateLibrary
        programName={programName}
        filter={filter}
        onFilterChange={setFilter}
        templates={templates}
        assignedTemplateIds={assignedTemplateIds}
        catalogItems={catalogItems}
        selectedDayLabel={selectedDayLabel}
        canAssign={canAssign}
        catalogBusySlug={catalogBusySlug}
        dragEnabled={!inSheet}
        embedded={inSheet}
        onCreateTemplate={() => {
          setLibraryOpen(false)
          setCreateOpen(true)
        }}
        onOpenTemplate={openEditor}
        onAssignTemplate={(templateId) => {
          void assignTemplate(templateId)
        }}
        onOpenCatalog={(slug) => {
          void handleCatalog(slug, false)
        }}
        onAssignCatalog={(slug) => {
          void handleCatalog(slug, true)
        }}
      />
    )
  }

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveDragLabel(null)}
    >
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        {isWide ? (
          <div className="min-w-0">
            {editingTemplateId ? (
              <div className="rounded-[20px] bg-surface p-4">{editorPanel}</div>
            ) : (
              renderLibrary(false)
            )}
          </div>
        ) : null}

        <div className="min-w-0 space-y-4 lg:sticky lg:top-4">
          <ProgramMultiMonthCalendar
            startDate={startDate}
            durationWeeks={durationWeeks}
            markers={markers}
            sessionDots={sessionDots}
            selected={selected}
            onSelect={setSelected}
            singleMonth={!isWide}
          />
          <ProgramDayDetail
            onAddSession={isWide ? undefined : () => setLibraryOpen(true)}
            onImportSession={
              onImportSession
                ? () => onImportSession(toProgramDayIso(selected))
                : undefined
            }
            date={selected}
            inRange={inRange}
            sessions={daySessions}
            addRecurrence={addRecurrence}
            onAddRecurrenceChange={setAddRecurrence}
            onOpenSession={openEditor}
            onRemove={onRemove}
            onChangeTime={(sessionId, timeLocal) => {
              void onChangeTime(sessionId, timeLocal)
            }}
            onExtendRecurrence={(session, intervalWeeks) => {
              void handleExtendRecurrence(session, intervalWeeks)
            }}
          />
        </div>
      </div>

      <DragOverlay>
        {activeDragLabel ? (
          <div className="rounded-[12px] bg-surface2 px-3 py-2 text-sm font-bold text-text">
            {activeDragLabel}
          </div>
        ) : null}
      </DragOverlay>

      {isWide ? null : (
        <>
          <ProgramBuilderSheet
            open={libraryOpen}
            onOpenChange={setLibraryOpen}
            title="Bibliothèque"
            description={`Ajouter au ${selectedDayLabel}`}
          >
            {renderLibrary(true)}
          </ProgramBuilderSheet>
          <ProgramBuilderSheet
            open={editingTemplateId != null}
            onOpenChange={(open) => {
              if (!open) {
                setEditingTemplateId(null)
              }
            }}
            title="Adapter la séance"
            hideHeader
          >
            {editorPanel}
          </ProgramBuilderSheet>
        </>
      )}

      <ProgramCreateTemplateDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        pickerReturnTo={pickerReturnTo}
        onCreated={(templateId) => {
          setFilter('all')
          setEditingTemplateId(templateId)
        }}
      />
    </DndContext>
  )
}
