import { Clock, Pencil, Repeat, Trash2 } from 'lucide-react'

import { describeScheduledSession } from '@/components/schedule/ScheduleSessionForm'
import { Switch } from '@/components/ui/switch'
import type { ScheduledSessionRecord } from '@/lib/graphql/operations'
import { cn } from '@/lib/utils'

type ScheduledSessionRowProps = {
  session: ScheduledSessionRecord
  onEdit: () => void
  onToggleActive: (active: boolean) => void
  onDelete: () => void
}

const iconButtonClass =
  'inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-foreground transition-transform duration-120 active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus'

export function ScheduledSessionRow({
  session,
  onEdit,
  onToggleActive,
  onDelete,
}: ScheduledSessionRowProps) {
  const isWeekly = session.recurrence_type === 'weekly'
  const isAba = session.recurrence_type === 'aba'
  const isRecurring = isWeekly || isAba
  const statusLabel = session.is_active ? 'Actif' : 'Pause'
  const switchLabel = `${session.title}, ${session.is_active ? 'actif' : 'en pause'}`

  return (
    <article className="flex flex-col gap-2.5 rounded-2xl bg-surface2 p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="min-w-0 truncate text-base font-bold text-foreground">
          {session.title}
        </h3>
        <span className="flex shrink-0 items-center gap-2">
          <span className="text-xs font-semibold text-text2">{statusLabel}</span>
          <Switch
            checked={session.is_active}
            onCheckedChange={onToggleActive}
            aria-label={switchLabel}
            className={cn(
              'h-7 w-12 border-0 data-[state=checked]:bg-accent-fill data-[state=unchecked]:bg-line-strong',
              '[&_[data-slot=switch-thumb]]:size-[22px] [&_[data-slot=switch-thumb]]:bg-surface data-[state=checked]:[&_[data-slot=switch-thumb]]:translate-x-[22px] data-[state=checked]:[&_[data-slot=switch-thumb]]:bg-cta-fg',
            )}
          />
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 rounded-[10px] bg-surface px-2 py-0.5 text-xs font-semibold text-text2">
          <Repeat className="size-3" strokeWidth={2} aria-hidden />
          {isAba ? 'ABA' : isRecurring ? 'RÉCURRENT' : 'PONCTUEL'}
        </span>
      </div>

      <p className="text-[13px] leading-snug text-text2">
        {describeScheduledSession(session)}
        {!isAba && session.workout_template?.name
          ? ` · ${session.workout_template.name}`
          : ''}
      </p>

      <div className="flex min-h-11 items-center justify-between">
        {session.time_local ? (
          <span className="inline-flex items-center gap-1.5 text-[13px] text-text2">
            <Clock className="size-4" strokeWidth={1.75} aria-hidden />
            {session.time_local.slice(0, 5)}
          </span>
        ) : (
          <span />
        )}
        <span className="flex gap-1">
          <button
            type="button"
            className={iconButtonClass}
            aria-label={`Modifier ${session.title}`}
            onClick={onEdit}
          >
            <Pencil className="size-[18px]" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            className={iconButtonClass}
            aria-label={`Supprimer ${session.title}`}
            onClick={onDelete}
          >
            <Trash2 className="size-[18px]" strokeWidth={1.75} />
          </button>
        </span>
      </div>
    </article>
  )
}
