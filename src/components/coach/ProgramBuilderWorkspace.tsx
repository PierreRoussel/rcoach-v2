import {
  DndContext,
  DragOverlay,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { format, parseISO } from 'date-fns'
import { fr } from 'date-fns/locale'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'

import { ProgramBuilderSheet } from '@/components/coach/ProgramBuilderSheet'
import { ProgramCreateTemplateDialog } from '@/components/coach/ProgramCreateTemplateDialog'
import {
  ProgramDayDetail,
  type ProgramRecurrenceBounds,
} from '@/components/coach/ProgramDayDetail'
import { ProgramRangeCalendar } from '@/components/coach/ProgramRangeCalendar'
import { PlannedLoadsDialog } from '@/components/workout/PlannedLoadsDialog'
import {
  adjustProgramSnapshot,
  snapshotToPlannedLines,
  type ProgramTemplateSnapshot,
} from '@/lib/coach/program-snapshot'
import { ProgramSessionEditorPanel } from '@/components/coach/ProgramSessionEditorPanel'
import { ProgramTemplateLibrary } from '@/components/coach/ProgramTemplateLibrary'
import { BREAKPOINT_QUERIES, useMediaQuery } from '@/hooks/useMediaQuery'
import type { CatalogSessionTemplateView } from '@/lib/catalog/session-templates'
import {
  buildProgramSessionDots,
  datesInDayRange,
  expandBoundedRecurrenceSlots,
  normalizeDayRange,
  programEndDate,
  programRangeMonday,
  type ProgramDayRange,
  isDateInProgramRange,
  parseProgramBuilderDragId,
  parseProgramDayDropId,
  scheduledDateForSession,
  sessionSnapshotFromRecord,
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
import type { WorkoutTemplate } from '@/lib/graphql/operations'

export type ProgramBuilderWorkspaceProps = {
  /** Client du programme (vide tant qu'aucun n'est choisi). */
  athleteId: string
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
  /** Nouvelle copie de la séance (séries / charges adaptées pour cette date). */
  onAdaptSession: (sessionId: string, snapshot: ProgramTemplateSnapshot) => Promise<unknown>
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
  athleteId,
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
  onAdaptSession,
  onChangeTime,
  onImportCatalog,
  onTemplateDeleted,
}: ProgramBuilderWorkspaceProps) {
  const sensors = useSortableSensors()
  /** Two panes from `lg`; below, one panel at a time with sheets (rule 31). */
  const isWide = useMediaQuery(BREAKPOINT_QUERIES.lg)
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [filter, setFilter] = useState<ProgramLibraryFilter>('all')
  const [range, setRange] = useState<ProgramDayRange>(() => {
    const initial = initialSelectedDate ?? parseStartDate(startDate)
    return normalizeDayRange(initial, initial)
  })
  const selected = range.start
  const setSelected = (date: Date) => setRange(normalizeDayRange(date, date))
  const [recurrenceBounds, setRecurrenceBounds] = useState<ProgramRecurrenceBounds>({
    from: '',
    until: '',
  })
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(
    initialEditTemplateId ?? null,
  )
  const [createOpen, setCreateOpen] = useState(false)
  const [adapting, setAdapting] = useState<ProgramSessionRecord | null>(null)
  const adaptingSnapshot = adapting ? sessionSnapshotFromRecord(adapting) : null
  const adaptingDate = adapting
    ? scheduledDateForSession(startDate, adapting.week_index, adapting.day_of_week)
    : null
  const [addRecurrence, setAddRecurrence] =
    useState<ProgramRecurrenceIntervalWeeks | null>(null)
  const [activeDragLabel, setActiveDragLabel] = useState<string | null>(null)

  const sessionDots = useMemo(
    () => buildProgramSessionDots(sessions, startDate),
    [sessions, startDate],
  )

  const rangeDates = datesInDayRange(range).filter((date) =>
    isDateInProgramRange(startDate, durationWeeks, date),
  )
  const isMultiDay = range.end.getTime() !== range.start.getTime()
  const inRange = rangeDates.length > 0
  const sessionDates = new Map<string, Date>()
  const daySessions = rangeDates.flatMap((date) =>
    sessionsOnDate(sessions, startDate, date).map((session) => {
      sessionDates.set(session.id, date)
      return session
    }),
  )
  const programStartIso = format(programRangeMonday(startDate) ?? selected, 'yyyy-MM-dd')
  const programEndIso = format(programEndDate(startDate, durationWeeks) ?? selected, 'yyyy-MM-dd')
  const assignedTemplateIds = sessions.map((session) => session.workout_template_id)
  const selectedDayLabel = isMultiDay
    ? `${rangeDates.length} jours (${format(range.start, 'd MMM', { locale: fr })} → ${format(range.end, 'd MMM', { locale: fr })})`
    : format(selected, 'EEEE d MMMM', { locale: fr })
  const canAssign = inRange

  function boundedSlots(anchorDate: Date, intervalWeeks: ProgramRecurrenceIntervalWeeks) {
    // Début vide = le jour lui-même ; sur une plage, chaque jour garde son propre point de départ.
    const from = recurrenceBounds.from
      ? parseISO(`${recurrenceBounds.from}T12:00:00`)
      : anchorDate
    return expandBoundedRecurrenceSlots({
      startDateIso: startDate,
      durationWeeks,
      anchorDate,
      intervalWeeks,
      from,
      until: recurrenceBounds.until
        ? parseISO(`${recurrenceBounds.until}T12:00:00`)
        : null,
    })
  }

  async function assignTemplateToDates(templateId: string, dates: Date[]) {
    for (const date of dates) {
      await assignTemplateToDate(templateId, date)
    }
  }

  async function assignTemplateToDate(templateId: string, date: Date) {
    const slots =
      addRecurrence != null
        ? boundedSlots(date, addRecurrence)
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
    await assignTemplateToDates(templateId, rangeDates)
  }

  function openEditor(templateId: string) {
    setLibraryOpen(false)
    setEditingTemplateId(templateId)
  }

  async function handleCatalog(slug: string, assign: boolean, dates = rangeDates) {
    setLibraryOpen(false)
    const templateId = await onImportCatalog(slug)
    if (assign) {
      await assignTemplateToDates(templateId, dates)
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

    const expanded = boundedSlots(sessionDate, intervalWeeks)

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

    // Dépôt dans la plage sélectionnée : la plage entière reçoit le modèle.
    const targetDates =
      isMultiDay && rangeDates.some((day) => day.getTime() === date.getTime())
        ? rangeDates
        : [date]
    if (targetDates.length === 1) {
      setSelected(date)
    }

    if (drag.kind === 'template') {
      void assignTemplateToDates(drag.templateId, targetDates)
      return
    }

    void handleCatalog(drag.slug, true, targetDates)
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
      <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)] 2xl:grid-cols-[340px_minmax(0,1fr)] lg:items-start">
        {isWide ? (
          // Colonne bibliothèque : collante, à hauteur d'écran, avec son propre défilement.
          <div
            className="min-w-0 lg:sticky lg:top-4 lg:max-h-[calc(100svh-2rem)] lg:overflow-y-auto lg:overscroll-contain lg:rounded-[20px]"
            data-testid="program-library-column"
          >
            {editingTemplateId ? (
              <div className="rounded-[20px] bg-surface p-4">{editorPanel}</div>
            ) : (
              renderLibrary(false)
            )}
          </div>
        ) : null}

        <div className="min-w-0 space-y-4 xl:grid xl:grid-cols-[minmax(0,1fr)_280px] 2xl:grid-cols-[minmax(0,1fr)_320px] xl:items-start xl:gap-4 xl:space-y-0">
          <ProgramRangeCalendar
            key={`${startDate}:${durationWeeks}`}
            startDate={startDate}
            durationWeeks={durationWeeks}
            sessionDots={sessionDots}
            range={range}
            onRangeChange={setRange}
            singleMonth={!isWide}
          />
          <div className="xl:sticky xl:top-4">
          <ProgramDayDetail
            rangeEnd={isMultiDay ? range.end : null}
            programStartIso={programStartIso}
            programEndIso={programEndIso}
            recurrenceBounds={recurrenceBounds}
            onRecurrenceBoundsChange={setRecurrenceBounds}
            sessionDates={sessionDates}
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
            onAdaptSession={setAdapting}
            onChangeTime={(sessionId, timeLocal) => {
              void onChangeTime(sessionId, timeLocal)
            }}
            onExtendRecurrence={(session, intervalWeeks) => {
              void handleExtendRecurrence(session, intervalWeeks)
            }}
          />
          </div>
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

      {adapting && adaptingSnapshot ? (
        <PlannedLoadsDialog
          title={
            adaptingDate
              ? `Séance du ${format(adaptingDate, 'd MMMM', { locale: fr })}`
              : 'Adapter la séance'
          }
          description={`${adaptingSnapshot.name} : ces valeurs ne valent que pour cette date, votre modèle ne change pas.`}
          lines={snapshotToPlannedLines(adaptingSnapshot)}
          athleteId={athleteId || null}
          onSave={async (lines) => {
            await onAdaptSession(adapting.id, adjustProgramSnapshot(adaptingSnapshot, lines))
            toast.success('Charges enregistrées pour cette date')
          }}
          onClose={() => setAdapting(null)}
        />
      ) : null}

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
