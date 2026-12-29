import { AlertCircle } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { ClassSheet } from '@/components/group-class/ClassSheet'
import { Notice, SwitchRow } from '@/components/group-class/class-ui'
import { CancelDeadlineField, GuestSwitch } from '@/components/group-class/coach/ClassForm'
import { PaymentFields } from '@/components/group-class/coach/PaymentFields'
import { SegmentedChoice } from '@/components/group-class/SegmentedChoice'
import { Field, LevelChoice } from '@/components/group-class/coach/fields'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useUpdateGroupClass } from '@/hooks/useCoachGroupClasses'
import { describeCoachError } from '@/lib/group-class/errors'
import { ACCESS_OPTIONS } from '@/lib/group-class/labels'
import { paymentUrlError } from '@/lib/group-class/payment'
import type { CoachGroupClass } from '@/lib/group-class/types'
import { fieldErrorProps } from '@/lib/ui/field-error'

/** Ce qui vaut pour toutes les dates. L'heure, le lieu et les places se changent sur une séance. */
export function ClassEditSheet({ groupClass, onClose }: { groupClass: CoachGroupClass; onClose: () => void }) {
  const [values, setValues] = useState({
    title: groupClass.title,
    description: groupClass.description,
    level: groupClass.level,
    access: groupClass.access,
    guest_allowed: groupClass.guest_allowed ?? true,
    cancel_deadline_minutes: groupClass.cancel_deadline_minutes,
    waitlist_enabled: groupClass.waitlist_enabled,
    price: groupClass.price_label ?? '',
    url: groupClass.payment_url ?? '',
    note: groupClass.payment_note ?? '',
    required: groupClass.payment_required ?? false,
  })
  const update = useUpdateGroupClass()
  const set = (changes: Partial<typeof values>) => setValues({ ...values, ...changes })
  const titleError = values.title.trim() ? undefined : 'Le titre est obligatoire.'
  const urlError = paymentUrlError(values.url) ?? undefined
  const online = groupClass.sessions.at(-1)?.online_url != null
  const live = groupClass.sessions.some((session) => session.live)

  return (
    <ClassSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title="Modifier la fiche"
      description="Pour changer l’heure, le lieu ou les places, ouvrez une séance."
    >
      <Field id="sheet-title" label="Titre" error={titleError}>
        <Input
          id="sheet-title"
          value={values.title}
          maxLength={80}
          onChange={(event) => set({ title: event.target.value })}
          {...fieldErrorProps('sheet-title', titleError)}
        />
      </Field>
      <Field id="sheet-description" label="Description" optional>
        <Textarea
          id="sheet-description"
          value={values.description}
          maxLength={600}
          className="min-h-24 rounded-2xl border-line-strong bg-surface px-4 py-3 text-base font-semibold md:text-base"
          onChange={(event) => set({ description: event.target.value })}
        />
      </Field>
      <LevelChoice value={values.level} onChange={(level) => set({ level })} />
      <div className="flex flex-col gap-1.5">
        <p className="text-sm font-semibold">Qui peut réserver</p>
        <SegmentedChoice
          label="Qui peut réserver"
          value={values.access}
          options={ACCESS_OPTIONS}
          onChange={(access) => set({ access })}
        />
        {values.access !== groupClass.access ? (
          <p className="text-[13px] text-text2">Les réservations déjà prises restent valables.</p>
        ) : null}
      </div>
      {live && values.access === 'link' ? (
        <GuestSwitch checked={values.guest_allowed} onChange={(guest_allowed) => set({ guest_allowed })} />
      ) : null}
      <CancelDeadlineField
        value={values.cancel_deadline_minutes}
        onChange={(cancel_deadline_minutes) => set({ cancel_deadline_minutes })}
      />
      <SwitchRow
        id="sheet-waitlist"
        label="Liste d’attente"
        hint="Place donnée au premier de la file jusqu’à 2 h avant."
        checked={values.waitlist_enabled}
        onChange={(waitlist_enabled) => set({ waitlist_enabled })}
      />
      <PaymentFields online={online} live={live} urlError={urlError} values={values} onChange={set} />
      {update.error ? (
        <Notice role="alert" tone="warning" icon={AlertCircle}>
          {describeCoachError(update.error)}
        </Notice>
      ) : null}
      <Button
        variant="pill"
        disabled={Boolean(titleError ?? urlError) || update.isPending}
        onClick={() =>
          update.mutate(
            {
              classId: groupClass.id,
              changes: {
                title: values.title.trim(),
                description: values.description.trim(),
                level: values.level,
                access: values.access,
                ...(live && { guest_allowed: values.guest_allowed }),
                cancel_deadline_minutes: values.cancel_deadline_minutes,
                waitlist_enabled: values.waitlist_enabled,
                price_label: values.price.trim() || null,
                payment_url: values.url.trim() || null,
                payment_note: values.note.trim() || null,
                payment_required: values.required,
              },
            },
            {
              onSuccess: () => {
                toast.success('Fiche enregistrée.')
                onClose()
              },
            },
          )
        }
      >
        {update.isPending ? 'Enregistrement…' : 'Enregistrer'}
      </Button>
      <Button variant="tonal" onClick={onClose}>
        Ne rien changer
      </Button>
    </ClassSheet>
  )
}
