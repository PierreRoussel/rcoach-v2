import { AlertCircle, Mail } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { ClassSheet } from '@/components/group-class/ClassSheet'
import { Notice, NumberStepper } from '@/components/group-class/class-ui'
import { ClassSelect, Field } from '@/components/group-class/coach/fields'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useUpdateGroupClassSessions } from '@/hooks/useCoachGroupClasses'
import { DURATION_CHOICES } from '@/lib/group-class/class-form'
import { GroupClassError, describeCoachError } from '@/lib/group-class/errors'
import { formatClock, formatDayShort } from '@/lib/group-class/format'
import { formatDuration, plural, slotDay } from '@/lib/group-class/labels'
import {
  canApplyToSeries,
  notifiesPeople,
  sessionChanges,
  sessionEditValues,
  validateSessionEdit,
} from '@/lib/group-class/session-edit'
import type { CoachSessionDetail, SessionScope } from '@/lib/group-class/types'
import { fieldErrorProps } from '@/lib/ui/field-error'
import { cn } from '@/lib/utils'

/** Champs, puis portée si la série continue, puis refus éventuel avec les dates en cause. */
export function SessionEditSheet({
  session,
  onClose,
}: {
  session: CoachSessionDetail
  onClose: () => void
}) {
  const [values, setValues] = useState(() => sessionEditValues(session))
  const [submitted, setSubmitted] = useState(false)
  const [step, setStep] = useState<'fields' | 'scope'>('fields')
  const [scope, setScope] = useState<SessionScope>('one')
  const update = useUpdateGroupClassSessions()

  const online = session.online_url !== null
  const errors = submitted ? validateSessionEdit(values, online) : {}
  const changes = sessionChanges(session, values)
  const changed = Object.keys(changes).length > 0
  const notifies = notifiesPeople(changes)
  const before = sessionEditValues(session)
  const set = (next: Partial<typeof values>) => {
    update.reset()
    setValues({ ...values, ...next })
  }
  const shortDay = formatDayShort(session.starts_at, session.time_zone)

  function save(chosen: SessionScope) {
    update.mutate(
      { sessionId: session.id, scope: chosen, changes },
      {
        onSuccess: (result) => {
          toast.success(
            [
              result.sessions > 1 ? `${plural(result.sessions, 'séance')} modifiées.` : 'Séance modifiée.',
              result.people > 0
                ? `${plural(result.people, 'personne')} ${result.people > 1 ? 'prévenues' : 'prévenue'} par email.`
                : '',
            ]
              .filter(Boolean)
              .join(' '),
          )
          onClose()
        },
      },
    )
  }

  function next() {
    setSubmitted(true)
    if (Object.keys(validateSessionEdit(values, online)).length > 0) return
    if (canApplyToSeries(changes, session.following.count)) setStep('scope')
    else save('one')
  }

  const refusal =
    update.error instanceof GroupClassError && update.error.code === 'capacity_too_low'
      ? update.error.sessions
      : null
  const failure =
    update.error && !refusal ? (
      <Notice role="alert" tone="warning" icon={AlertCircle}>
        {describeCoachError(update.error)}
      </Notice>
    ) : null

  if (refusal) {
    const minimum = Math.max(...refusal.map((item) => item.confirmed))
    return (
      <ClassSheet
        open
        onOpenChange={(open) => !open && onClose()}
        title={`${plural(values.capacity, 'place')}, c’est trop peu`}
        description={`${refusal.length > 1 ? `${refusal.length} séances ont` : 'Une séance a'} déjà plus d’inscrits. Rien n’a été modifié.`}
      >
        <ul className="flex max-h-[40dvh] flex-col gap-2 overflow-y-auto">
          {refusal.map((item) => (
            <li
              key={item.session_id}
              className="flex items-center justify-between gap-3 rounded-[12px] bg-surface2 px-4 py-3 text-[15px]"
            >
              <span className="font-bold">{slotDay({ ...item, ends_at: item.starts_at }, { year: false })}</span>
              <span className="tabular-nums">{plural(item.confirmed, 'inscrit')}</span>
            </li>
          ))}
        </ul>
        <p className="text-sm text-text2">
          Gardez au moins {plural(minimum, 'place')}
          {refusal.length > 1 || scope === 'following'
            ? ' pour toute la série, ou modifiez les séances une par une.'
            : ' pour cette séance.'}
        </p>
        <Button
          variant="pill"
          onClick={() => {
            update.reset()
            setStep('fields')
          }}
        >
          Corriger les places
        </Button>
      </ClassSheet>
    )
  }

  if (step === 'scope') {
    const lastDay = session.following.last_starts_at
      ? formatDayShort(session.following.last_starts_at, session.time_zone)
      : ''
    const options = [
      {
        value: 'one' as const,
        title: 'Cette séance',
        text: `${slotDay(session, { year: false })}, ${plural(session.confirmed, 'inscrit')}`,
      },
      {
        value: 'following' as const,
        title: 'Celle-ci et les suivantes',
        text: `${plural(session.following.count, 'séance')}, du ${shortDay} au ${lastDay}`,
      },
    ]
    return (
      <ClassSheet
        open
        onOpenChange={(open) => !open && onClose()}
        title={
          Object.keys(changes).length === 1 && changes.local_time
            ? 'Appliquer le nouvel horaire à'
            : 'Appliquer les changements à'
        }
        description={
          changes.local_time
            ? `${formatClock(values.time)} au lieu de ${formatClock(before.time)}.`
            : 'Seuls les champs modifiés changent.'
        }
      >
        <div role="radiogroup" aria-label="Séances concernées" className="flex flex-col gap-2.5">
          {options.map((option) => {
            const selected = scope === option.value
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setScope(option.value)}
                className={cn(
                  'flex items-start gap-3 rounded-2xl border-2 border-transparent bg-surface2 px-4 py-3.5 text-left outline-none focus-visible:outline-3 focus-visible:outline-focus',
                  selected && 'border-accent-ui',
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-line-strong',
                    selected && 'border-accent-ui',
                  )}
                >
                  {selected ? <span className="size-2.5 rounded-full bg-accent-ui" /> : null}
                </span>
                <span>
                  <span className="block text-[15px] font-bold">{option.title}</span>
                  <span className="block text-[13px] text-text2">{option.text}</span>
                </span>
              </button>
            )
          })}
        </div>
        {notifies ? (
          <Notice icon={Mail}>
            Chaque personne concernée reçoit un seul email avec toutes ses dates. Elle peut annuler sans
            mention « tardive ».
          </Notice>
        ) : null}
        {failure}
        <Button variant="pill" disabled={update.isPending} onClick={() => save(scope)}>
          {update.isPending ? 'Enregistrement…' : notifies ? 'Enregistrer et prévenir' : 'Enregistrer'}
        </Button>
        <Button variant="tonal" onClick={() => setStep('fields')}>
          Retour
        </Button>
      </ClassSheet>
    )
  }

  const series = canApplyToSeries(changes, session.following.count)
  return (
    <ClassSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Modifier la séance du ${shortDay}`}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field id="edit-date" label="Date" error={errors.date} className="max-[400px]:col-span-2">
          <Input
            id="edit-date"
            type="date"
            value={values.date}
            onChange={(event) => set({ date: event.target.value })}
            {...fieldErrorProps('edit-date', errors.date)}
          />
        </Field>
        <Field
          id="edit-time"
          label="Heure"
          error={errors.time}
          hint={values.time !== before.time ? `Avant : ${formatClock(before.time)}.` : undefined}
          className="max-[400px]:col-span-2"
        >
          <Input
            id="edit-time"
            type="time"
            value={values.time}
            onChange={(event) => set({ time: event.target.value })}
            {...fieldErrorProps('edit-time', errors.time)}
          />
        </Field>
        <Field id="edit-duration" label="Durée">
          <ClassSelect
            id="edit-duration"
            value={values.duration}
            onChange={(event) => set({ duration: Number(event.target.value) })}
          >
            {[...new Set([...DURATION_CHOICES, before.duration])]
              .sort((a, b) => a - b)
              .map((minutes) => (
                <option key={minutes} value={minutes}>
                  {formatDuration(minutes)}
                </option>
              ))}
          </ClassSelect>
        </Field>
        <Field id="edit-capacity" label="Places" error={errors.capacity}>
          <NumberStepper
            id="edit-capacity"
            label="Places"
            value={values.capacity}
            min={1}
            max={200}
            invalid={Boolean(errors.capacity)}
            onChange={(capacity) => set({ capacity })}
          />
        </Field>
      </div>
      {online ? (
        <Field id="edit-url" label="Lien de la visio" error={errors.onlineUrl}>
          <Input
            id="edit-url"
            type="url"
            value={values.onlineUrl}
            maxLength={500}
            onChange={(event) => set({ onlineUrl: event.target.value })}
            {...fieldErrorProps('edit-url', errors.onlineUrl)}
          />
        </Field>
      ) : (
        <>
          <Field id="edit-venue" label="Lieu" error={errors.venue}>
            <Input
              id="edit-venue"
              value={values.venue}
              maxLength={80}
              onChange={(event) => set({ venue: event.target.value })}
              {...fieldErrorProps('edit-venue', errors.venue)}
            />
          </Field>
          <Field id="edit-address" label="Adresse" optional>
            <Input
              id="edit-address"
              value={values.address}
              maxLength={160}
              onChange={(event) => set({ address: event.target.value })}
            />
          </Field>
        </>
      )}
      {failure}
      <Button variant="pill" disabled={!changed || update.isPending} onClick={next}>
        {update.isPending
          ? 'Enregistrement…'
          : series
            ? 'Continuer'
            : notifies
              ? 'Enregistrer et prévenir'
              : 'Enregistrer'}
      </Button>
      <Button variant="tonal" onClick={onClose}>
        Ne rien changer
      </Button>
    </ClassSheet>
  )
}
