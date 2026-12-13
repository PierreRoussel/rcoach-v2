import { format, parseISO } from 'date-fns'
import { fr } from 'date-fns/locale'
import { useMemo, useState } from 'react'

import { ProgramDayDetail } from '@/components/coach/ProgramDayDetail'
import { ProgramSessionEditorPanel } from '@/components/coach/ProgramSessionEditorPanel'
import { ProgramTemplateLibrary } from '@/components/coach/ProgramTemplateLibrary'
import { WorkoutCalendar } from '@/components/schedule/WorkoutCalendar'
import type { CatalogSessionTemplateView } from '@/lib/catalog/session-templates'
import {
  buildProgramSessionDots,
  isDateInProgramRange,
  sessionSlotFromDate,
  sessionsOnDate,
  type ProgramLibraryFilter,
  type ProgramSessionRecord,
} from '@/lib/coach/program-builder'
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
  busySlot?: string | null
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
}

function parseStartDate(startDate: string): Date {
  const parsed = parseISO(`${startDate}T12:00:00`)
  if (Number.isNaN(parsed.getTime())) {
    return new Date()
  }
  return parsed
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
  catalogBusySlug = null,
  onAssign,
  onRemove,
  onChangeTime,
  onImportCatalog,
}: ProgramBuilderWorkspaceProps) {
  const [filter, setFilter] = useState<ProgramLibraryFilter>('all')
  const [selected, setSelected] = useState<Date>(() => parseStartDate(startDate))
  const [month, setMonth] = useState<Date>(() => parseStartDate(startDate))
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(
    initialEditTemplateId ?? null,
  )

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

  async function assignTemplate(templateId: string) {
    const slot = sessionSlotFromDate(startDate, selected)
    if (!slot || !canAssign) {
      return
    }

    await onAssign(slot.weekIndex, slot.dayOfWeek, templateId)
  }

  async function handleCatalog(slug: string, assign: boolean) {
    const templateId = await onImportCatalog(slug)
    if (assign) {
      await assignTemplate(templateId)
      return
    }

    setEditingTemplateId(templateId)
    setFilter('all')
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      <div className="min-w-0">
        {editingTemplateId ? (
          <div className="rounded-[20px] bg-surface p-4">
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
            />
          </div>
        ) : (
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
            onOpenTemplate={setEditingTemplateId}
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
        )}
      </div>

      <div className="min-w-0 space-y-4 lg:sticky lg:top-4">
        <WorkoutCalendar
          markers={markers}
          sessionDots={sessionDots}
          mode="full"
          showLegend={false}
          showNutrition={false}
          selected={selected}
          onSelect={(date) => {
            if (date) {
              setSelected(date)
            }
          }}
          month={month}
          onMonthChange={setMonth}
        />
        <ProgramDayDetail
          date={selected}
          inRange={inRange}
          sessions={daySessions}
          onOpenSession={setEditingTemplateId}
          onRemove={onRemove}
          onChangeTime={(sessionId, timeLocal) => {
            void onChangeTime(sessionId, timeLocal)
          }}
        />
      </div>
    </div>
  )
}
