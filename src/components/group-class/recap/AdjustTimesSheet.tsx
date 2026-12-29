import { AlertCircle } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { ClassSheet } from '@/components/group-class/ClassSheet'
import { Notice } from '@/components/group-class/class-ui'
import { Field } from '@/components/group-class/coach/fields'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAdjustWorkoutTimes } from '@/hooks/useClassHeartRate'
import { adjustedSpan } from '@/lib/group-class/adjust-times'
import { describeClassError } from '@/lib/group-class/errors'
import { localTimeKey } from '@/lib/group-class/format'
import { slotDay } from '@/lib/group-class/labels'
import { fieldErrorProps } from '@/lib/ui/field-error'

export function AdjustTimesSheet({
  workout,
  timeZone,
  onClose,
}: {
  workout: { id: string; started_at: string; ended_at: string }
  timeZone: string
  onClose: () => void
}) {
  const [start, setStart] = useState(() => localTimeKey(workout.started_at, timeZone))
  const [end, setEnd] = useState(() => localTimeKey(workout.ended_at, timeZone))
  const [submitted, setSubmitted] = useState(false)
  const adjust = useAdjustWorkoutTimes()
  const span = adjustedSpan(workout, start, end, timeZone, new Date())
  const error = submitted && 'error' in span ? span.error : undefined

  return (
    <ClassSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title="Ajuster les horaires"
      description={`${slotDay({ ...workout, starts_at: workout.started_at, ends_at: workout.ended_at, time_zone: timeZone }, { year: false })}. Utile si le cours a débordé. Le cardio de ta montre est relu.`}
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          setSubmitted(true)
          if ('error' in span) return
          adjust.mutate(
            { id: workout.id, ...span },
            {
              onSuccess: () => {
                toast.success('Horaires enregistrés.')
                onClose()
              },
            },
          )
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <Field id="class-start" label="Début">
            <Input id="class-start" type="time" value={start} onChange={(event) => setStart(event.target.value)} />
          </Field>
          <Field id="class-end" label="Fin" error={error}>
            <Input
              id="class-end"
              type="time"
              value={end}
              onChange={(event) => setEnd(event.target.value)}
              {...fieldErrorProps('class-end', error)}
            />
          </Field>
        </div>
        {adjust.error ? (
          <Notice role="alert" tone="warning" icon={AlertCircle}>
            {describeClassError(adjust.error)}
          </Notice>
        ) : null}
        <Button type="submit" variant="pill" disabled={adjust.isPending}>
          {adjust.isPending ? 'Enregistrement…' : 'Enregistrer'}
        </Button>
      </form>
    </ClassSheet>
  )
}
