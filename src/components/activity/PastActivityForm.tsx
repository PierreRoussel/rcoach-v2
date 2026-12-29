import { Link } from '@tanstack/react-router'
import { format as formatDate, subMinutes } from 'date-fns'
import { ArrowLeft, Minus, Plus } from 'lucide-react'
import { useState } from 'react'

import { ActivityShell } from '@/components/activity/ActivityShell'
import { EffortScale } from '@/components/activity/EffortScale'
import { activityFormat } from '@/components/activity/formats/registry'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useSaveActivity } from '@/hooks/useSaveActivity'
import { manualActivityError, manualActivityToSync } from '@/lib/activity/save'
import type { Sport } from '@/lib/activity/sports'
import type { ActivityFields } from '@/lib/activity/types'
import { describeActionError } from '@/lib/ui/query-error'

const DEFAULT_MINUTES = 45
const STEP_MINUTES = 5

/** « Déjà faite » : la séance se note après coup. */
export function PastActivityForm({ sport }: { sport: Sport }) {
  const save = useSaveActivity()
  const format = activityFormat(sport.format)
  const [clientId] = useState(() => crypto.randomUUID())
  const [initial] = useState(() => subMinutes(new Date(), DEFAULT_MINUTES))
  const [day, setDay] = useState(() => formatDate(initial, 'yyyy-MM-dd'))
  const [time, setTime] = useState(() => formatDate(initial, 'HH:mm'))
  const [minutes, setMinutes] = useState(String(DEFAULT_MINUTES))
  const [fields, setFields] = useState<ActivityFields>({})
  const [perceivedEffort, setPerceivedEffort] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  const fieldsError = format.fieldsError?.(fields, { sportKey: sport.key }) ?? null
  const minutesValue = Number(minutes)

  function step(delta: number) {
    setError(null)
    setMinutes(String(Math.min(1_440, Math.max(STEP_MINUTES, (minutesValue || 0) + delta))))
  }

  function submit() {
    const input = { startedAt: new Date(`${day}T${time}`), minutes: minutesValue }
    const problem = manualActivityError(input, new Date())
    setError(problem)
    if (problem) return
    save.mutate(
      manualActivityToSync({ ...input, clientId, sport, fields, perceivedEffort }, format.buildResult({ sportKey: sport.key, fields })),
    )
  }

  const problem =
    error ?? (save.error ? describeActionError(save.error, 'Impossible d’enregistrer la séance.') : null)

  return (
    <ActivityShell color={format.color} testId="activity-past">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" asChild>
          <Link to="/app/sport" aria-label="Changer de sport">
            <ArrowLeft className="size-5" />
          </Link>
        </Button>
        <h1 className="min-w-0 truncate text-xl font-bold">{sport.label}</h1>
      </div>

      <section className="space-y-4 rounded-[20px] bg-surface p-5">
        <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3">
          <div className="space-y-2">
            <label htmlFor="past-day" className="block text-base font-bold">
              Jour
            </label>
            <Input
              id="past-day"
              type="date"
              className="px-3"
              value={day}
              onChange={(event) => {
                setError(null)
                setDay(event.target.value)
              }}
            />
          </div>
          <div className="space-y-2">
            <label htmlFor="past-time" className="block text-base font-bold">
              Début
            </label>
            <Input
              id="past-time"
              type="time"
              className="px-3"
              value={time}
              onChange={(event) => {
                setError(null)
                setTime(event.target.value)
              }}
            />
          </div>
        </div>
        <div className="space-y-2">
          <label htmlFor="past-minutes" className="block text-base font-bold">
            Durée en minutes
          </label>
          <div className="flex items-center gap-3">
            <Button type="button" variant="soft" size="icon" className="bg-surface2" aria-label="5 minutes de moins" onClick={() => step(-STEP_MINUTES)}>
              <Minus className="size-5" />
            </Button>
            <Input
              id="past-minutes"
              inputMode="numeric"
              className="text-center"
              maxLength={4}
              value={minutes}
              onChange={(event) => {
                setError(null)
                setMinutes(event.target.value.replace(/\D/g, ''))
              }}
            />
            <Button type="button" variant="soft" size="icon" className="bg-surface2" aria-label="5 minutes de plus" onClick={() => step(STEP_MINUTES)}>
              <Plus className="size-5" />
            </Button>
          </div>
        </div>
      </section>

      {format.Fields ? (
        <section className="rounded-[20px] bg-surface p-5">
          <format.Fields
            sportKey={sport.key}
            seconds={(minutesValue || 0) * 60}
            fields={fields}
            onChange={(next) => setFields((current) => ({ ...current, ...next }))}
          />
        </section>
      ) : null}

      <EffortScale value={perceivedEffort} onChange={setPerceivedEffort} />

      <div className="mt-auto space-y-2 pb-2">
        {problem ? (
          <p role="alert" className="text-sm text-destructive">
            {problem}
          </p>
        ) : null}
        <Button type="button" variant="pill" disabled={save.isPending || fieldsError !== null} onClick={submit}>
          {save.isPending ? 'Enregistrement…' : 'Enregistrer'}
        </Button>
      </div>
    </ActivityShell>
  )
}
