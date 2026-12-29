import { AlertCircle } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { ClassSheet } from '@/components/group-class/ClassSheet'
import { Notice, NumberStepper } from '@/components/group-class/class-ui'
import { DateList } from '@/components/group-class/coach/DateList'
import { SegmentedChoice } from '@/components/group-class/SegmentedChoice'
import { Field } from '@/components/group-class/coach/fields'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useExtendGroupClass } from '@/hooks/useCoachGroupClasses'
import { describeCoachError } from '@/lib/group-class/errors'
import { formatTime, localDateKey } from '@/lib/group-class/format'
import { deviceTimeZone, onlineLabel, placeLine, plural } from '@/lib/group-class/labels'
import { MAX_DATES_PER_PUBLICATION, extensionDates, isoWeekday } from '@/lib/group-class/recurrence'
import type { CoachGroupClass } from '@/lib/group-class/types'

export function ExtendSheet({ groupClass, onClose }: { groupClass: CoachGroupClass; onClose: () => void }) {
  const [mode, setMode] = useState<'weekly' | 'once'>('weekly')
  const [count, setCount] = useState(8)
  const [date, setDate] = useState('')
  const extend = useExtendGroupClass()

  const last = groupClass.sessions.at(-1)
  const open = groupClass.sessions.filter((session) => session.status === 'scheduled')
  const existing = (open.length > 0 ? open : groupClass.sessions).map((session) =>
    localDateKey(session.starts_at, session.time_zone),
  )
  const today = localDateKey(new Date().toISOString(), last?.time_zone ?? deviceTimeZone())
  const dates = mode === 'weekly' ? extensionDates(existing, count, today) : isoWeekday(date) ? [date] : []

  return (
    <ClassSheet
      open
      onOpenChange={(isOpen) => !isOpen && onClose()}
      title="Prolonger la série"
      description={
        last
          ? `Même heure, même durée et même lieu que la dernière séance : ${[formatTime(last.starts_at, last.time_zone), placeLine(last) || onlineLabel(last), plural(last.capacity, 'place')].join(', ')}.`
          : undefined
      }
    >
      <SegmentedChoice
        label="Dates à ajouter"
        value={mode}
        options={[
          { value: 'weekly', label: 'Même rythme' },
          { value: 'once', label: 'Une date' },
        ]}
        onChange={(value) => {
          extend.reset()
          setMode(value)
        }}
      />
      {mode === 'weekly' ? (
        <>
          <Field
            id="extend-count"
            label="Séances à ajouter"
            hint={`${MAX_DATES_PER_PUBLICATION} au plus à la fois.`}
          >
            <NumberStepper
              id="extend-count"
              label="Séances à ajouter"
              value={count}
              min={1}
              max={MAX_DATES_PER_PUBLICATION}
              onChange={setCount}
            />
          </Field>
          <div
            role="region"
            aria-label="Dates ajoutées"
            tabIndex={0}
            className="max-h-[34dvh] overflow-y-auto rounded-[12px] border border-line px-4 outline-none focus-visible:outline-3 focus-visible:outline-focus"
          >
            <DateList dates={dates} />
          </div>
        </>
      ) : (
        <Field id="extend-date" label="Date">
          <Input
            id="extend-date"
            type="date"
            min={today}
            value={date}
            onChange={(event) => {
              extend.reset()
              setDate(event.target.value)
            }}
          />
        </Field>
      )}
      {extend.error ? (
        <Notice role="alert" tone="warning" icon={AlertCircle}>
          {describeCoachError(extend.error)}
        </Notice>
      ) : null}
      <Button
        variant="pill"
        disabled={dates.length === 0 || extend.isPending}
        onClick={() =>
          extend.mutate(
            { classId: groupClass.id, dates },
            {
              onSuccess: ({ added }) => {
                toast.success(`${plural(added, 'séance')} ${added > 1 ? 'ajoutées' : 'ajoutée'}.`)
                onClose()
              },
            },
          )
        }
      >
        {extend.isPending
          ? 'Ajout…'
          : dates.length > 1
            ? `Ajouter ${plural(dates.length, 'séance')}`
            : 'Ajouter la séance'}
      </Button>
      <Button variant="tonal" onClick={onClose}>
        Annuler
      </Button>
    </ClassSheet>
  )
}
