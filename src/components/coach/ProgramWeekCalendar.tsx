import { Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  WEEKDAY_LABELS,
  sessionTitle,
  type ProgramSessionRecord,
} from '@/lib/coach/program-builder'
import { cn } from '@/lib/utils'
import type { WorkoutTemplate } from '@/lib/graphql/operations'

type ProgramWeekCalendarProps = {
  durationWeeks: number
  sessions: ProgramSessionRecord[]
  templates: WorkoutTemplate[]
  onAssign: (weekIndex: number, dayOfWeek: number, templateId: string) => void
  onRemove: (sessionId: string) => void
  busySlot?: string | null
}

function slotKey(weekIndex: number, dayOfWeek: number) {
  return `${weekIndex}-${dayOfWeek}`
}

export function ProgramWeekCalendar({
  durationWeeks,
  sessions,
  templates,
  onAssign,
  onRemove,
  busySlot = null,
}: ProgramWeekCalendarProps) {
  const sessionsBySlot = new Map<string, ProgramSessionRecord[]>()
  for (const session of sessions) {
    const key = slotKey(session.week_index, session.day_of_week)
    const list = sessionsBySlot.get(key) ?? []
    list.push(session)
    sessionsBySlot.set(key, list)
  }

  return (
    <div className="space-y-4">
      {Array.from({ length: durationWeeks }, (_, weekIndex) => (
        <div key={weekIndex} className="rounded-[20px] bg-surface p-4">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-brand-accent">
            Semaine {weekIndex + 1}
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
            {WEEKDAY_LABELS.map((label, dayOfWeek) => {
              const key = slotKey(weekIndex, dayOfWeek)
              const daySessions = sessionsBySlot.get(key) ?? []
              const isBusy = busySlot === key

              return (
                <div
                  key={key}
                  className="min-h-[120px] rounded-xl bg-surface2 p-2"
                >
                  <p className="mb-2 text-center text-xs font-bold text-text2">
                    {label}
                  </p>
                  <div className="space-y-1.5">
                    {daySessions.map((session) => (
                      <div
                        key={session.id}
                        className="rounded-lg bg-surface px-2 py-1.5 text-xs"
                      >
                        <p className="line-clamp-2 font-semibold text-text">
                          {sessionTitle(session)}
                        </p>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="mt-1 size-8"
                          aria-label="Retirer la séance"
                          onClick={() => onRemove(session.id)}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    ))}
                    <select
                      className={cn(
                        'h-9 w-full rounded-lg border border-line-strong bg-bg px-2 text-xs',
                        isBusy && 'opacity-60',
                      )}
                      disabled={isBusy || templates.length === 0}
                      value=""
                      onChange={(event) => {
                        const templateId = event.target.value
                        if (!templateId) {
                          return
                        }
                        onAssign(weekIndex, dayOfWeek, templateId)
                        event.target.value = ''
                      }}
                    >
                      <option value="">
                        {templates.length === 0
                          ? 'Aucun modèle'
                          : 'Ajouter…'}
                      </option>
                      {templates.map((template) => (
                        <option key={template.id} value={template.id}>
                          {template.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ))}
      {durationWeeks === 0 ? (
        <p className="text-sm text-text2">
          Choisissez une durée pour afficher le calendrier.
        </p>
      ) : null}
    </div>
  )
}