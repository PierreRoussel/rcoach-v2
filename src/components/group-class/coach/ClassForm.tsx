import { ChevronDown } from 'lucide-react'
import { useState } from 'react'

import { CARD, NumberStepper, SwitchRow } from '@/components/group-class/class-ui'
import { SegmentedChoice } from '@/components/group-class/SegmentedChoice'
import { ClassSelect, Field, LevelChoice, LiveChoice, WeekdayChoice } from '@/components/group-class/coach/fields'
import { PaymentFields } from '@/components/group-class/coach/PaymentFields'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import type { WorkoutTemplate } from '@/lib/graphql/operations'
import {
  CANCEL_DEADLINES,
  DURATION_CHOICES,
  applyTemplate,
  cancelDeadlineLabel,
  type ClassFormErrors,
  type ClassFormValues,
} from '@/lib/group-class/class-form'
import { ACCESS_OPTIONS, deviceTimeZone, formatDuration } from '@/lib/group-class/labels'
import { MAX_DATES_PER_PUBLICATION, isoWeekday } from '@/lib/group-class/recurrence'
import type { LiveRight } from '@/lib/group-class/types'
import { fieldErrorProps } from '@/lib/ui/field-error'
import { cn } from '@/lib/utils'

const TEXTAREA = 'min-h-24 rounded-2xl border-line-strong bg-surface px-4 py-3 text-base font-semibold md:text-base'

/** Fuseaux de l'appareil d'abord ; la liste complète manque sur d'anciens navigateurs. */
function timeZones(current: string): string[] {
  const all =
    typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : ['Europe/Paris']
  return [...new Set([current, deviceTimeZone(), ...all])]
}

export function ClassForm({
  values,
  errors,
  onChange,
  templates,
  liveRight,
}: {
  values: ClassFormValues
  errors: ClassFormErrors
  onChange: (values: ClassFormValues) => void
  templates: WorkoutTemplate[]
  liveRight?: LiveRight
}) {
  const [settingsOpen, setSettingsOpen] = useState(false)
  const set = (changes: Partial<ClassFormValues>) => onChange({ ...values, ...changes })
  const live = values.live && liveRight === 'ok'
  const template = templates.find((item) => item.id === values.templateId)

  function setDate(date: string) {
    const weekday = isoWeekday(date)
    const previous = isoWeekday(values.date)
    // Le jour de répétition suit la première date tant que le coach n'en a pas choisi d'autres.
    const follows =
      values.weekdays.length === 0 || (values.weekdays.length === 1 && values.weekdays[0] === previous)
    set({ date, ...(weekday && follows ? { weekdays: [weekday] } : {}) })
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <section className={CARD}>
        <h2 className="text-base font-bold">Le cours</h2>
        <Field
          id="class-template"
          label="Modèle"
          optional
          hint={
            templates.length > 0
              ? 'Il préremplit le titre et le programme affiché.'
              : 'Aucun modèle de séance pour l’instant. Le cours peut s’en passer.'
          }
        >
          <ClassSelect
            id="class-template"
            value={values.templateId}
            disabled={templates.length === 0}
            onChange={(event) =>
              onChange(
                applyTemplate(
                  values,
                  templates.find((item) => item.id === event.target.value),
                  template?.name,
                ),
              )
            }
          >
            <option value="">Sans modèle</option>
            {templates.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </ClassSelect>
        </Field>
        <Field id="class-title" label="Titre" error={errors.title}>
          <Input
            id="class-title"
            value={values.title}
            maxLength={80}
            placeholder="Donnez un nom à votre cours"
            onChange={(event) => set({ title: event.target.value })}
            {...fieldErrorProps('class-title', errors.title)}
          />
        </Field>
        <Field id="class-description" label="Description" optional>
          <Textarea
            id="class-description"
            value={values.description}
            maxLength={600}
            className={TEXTAREA}
            onChange={(event) => set({ description: event.target.value })}
          />
        </Field>
        <LevelChoice value={values.level} onChange={(level) => set({ level })} />
      </section>

      <section className={CARD}>
        <h2 className="text-base font-bold">Quand et où</h2>
        <div className="grid grid-cols-2 gap-3">
          <Field
            id="class-date"
            label={values.weekly ? 'Première date' : 'Date'}
            error={errors.date}
            className="max-[400px]:col-span-2"
          >
            <Input
              id="class-date"
              type="date"
              value={values.date}
              onChange={(event) => setDate(event.target.value)}
              {...fieldErrorProps('class-date', errors.date)}
            />
          </Field>
          <Field id="class-time" label="Heure" error={errors.time} className="max-[400px]:col-span-2">
            <Input
              id="class-time"
              type="time"
              value={values.time}
              onChange={(event) => set({ time: event.target.value })}
              {...fieldErrorProps('class-time', errors.time)}
            />
          </Field>
          <Field id="class-duration" label="Durée">
            <ClassSelect
              id="class-duration"
              value={values.duration}
              onChange={(event) => set({ duration: Number(event.target.value) })}
            >
              {DURATION_CHOICES.map((minutes) => (
                <option key={minutes} value={minutes}>
                  {formatDuration(minutes)}
                </option>
              ))}
            </ClassSelect>
          </Field>
          <Field id="class-capacity" label="Places" error={errors.capacity}>
            <NumberStepper
              id="class-capacity"
              label="Places"
              value={values.capacity}
              min={1}
              max={200}
              invalid={Boolean(errors.capacity)}
              onChange={(capacity) => set({ capacity })}
            />
          </Field>
        </div>
        <SegmentedChoice
          label="Où se passe le cours"
          value={values.online ? 'online' : 'place'}
          options={[
            { value: 'place', label: 'Sur place' },
            { value: 'online', label: 'En ligne' },
          ]}
          onChange={(value) => set({ online: value === 'online' })}
        />
        {values.online ? <LiveChoice live={live} right={liveRight} onChange={(next) => set({ live: next })} /> : null}
        {values.online && live ? (
          <p className="text-[13px] text-text2">
            50 places au plus. Vous seul voyez vos participants, entre eux ils ne se voient pas.
          </p>
        ) : values.online ? (
          <Field
            id="class-online-url"
            label="Lien de la visio"
            error={errors.onlineUrl}
            hint="Il n’est montré qu’aux inscrits confirmés."
          >
            <Input
              id="class-online-url"
              type="url"
              inputMode="url"
              value={values.onlineUrl}
              maxLength={500}
              placeholder="https://"
              onChange={(event) => set({ onlineUrl: event.target.value })}
              {...fieldErrorProps('class-online-url', errors.onlineUrl)}
            />
          </Field>
        ) : (
          <>
            <Field id="class-venue" label="Lieu" error={errors.venue}>
              <Input
                id="class-venue"
                value={values.venue}
                maxLength={80}
                placeholder="Nom de la salle ou du parc"
                onChange={(event) => set({ venue: event.target.value })}
                {...fieldErrorProps('class-venue', errors.venue)}
              />
            </Field>
            <Field id="class-address" label="Adresse" optional hint="Elle ouvre l’itinéraire chez vos participants.">
              <Input
                id="class-address"
                value={values.address}
                maxLength={160}
                autoComplete="off"
                onChange={(event) => set({ address: event.target.value })}
              />
            </Field>
          </>
        )}
      </section>

      <section className={CARD}>
        <h2 className="text-base font-bold">Répétition</h2>
        <SegmentedChoice
          label="Répétition"
          value={values.weekly ? 'weekly' : 'once'}
          options={[
            { value: 'once', label: 'Une fois' },
            { value: 'weekly', label: 'Chaque semaine' },
          ]}
          onChange={(value) => set({ weekly: value === 'weekly' })}
        />
        {values.weekly ? (
          <>
            <WeekdayChoice
              value={values.weekdays}
              error={errors.weekdays}
              onChange={(weekdays) => set({ weekdays })}
            />
            <Field
              id="class-count"
              label="Nombre de séances"
              hint={`${MAX_DATES_PER_PUBLICATION} au plus par publication.`}
            >
              <NumberStepper
                id="class-count"
                label="Nombre de séances"
                value={values.count}
                min={1}
                max={MAX_DATES_PER_PUBLICATION}
                onChange={(count) => set({ count })}
              />
            </Field>
          </>
        ) : null}
      </section>

      <Collapsible open={settingsOpen || Boolean(errors.paymentUrl)} onOpenChange={setSettingsOpen} className="rounded-[20px] bg-surface px-5">
        <CollapsibleTrigger className="flex min-h-16 w-full items-center gap-3 py-2.5 text-left outline-none focus-visible:outline-3 focus-visible:outline-focus">
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-bold">Réglages</span>
            <span className="block text-[13px] text-text2">
              {[
                values.access !== 'link'
                  ? 'Réservé à vos clients'
                  : values.online && live && values.guestAllowed
                    ? 'Ouvert avec le lien, sans compte'
                    : 'Ouvert avec le lien',
                values.cancelDeadline === 0
                  ? 'annulation libre jusqu’au début'
                  : `annulation libre jusqu’à ${cancelDeadlineLabel(values.cancelDeadline)}`,
                values.price.trim(),
              ]
                .filter(Boolean)
                .join(', ')}
            </span>
          </span>
          <ChevronDown
            className={cn('size-5 shrink-0 text-text2 transition-transform', (settingsOpen || errors.paymentUrl) && 'rotate-180')}
            aria-hidden
          />
        </CollapsibleTrigger>
        <CollapsibleContent className="flex flex-col gap-3.5 pt-1 pb-5">
          <SegmentedChoice
            label="Qui peut réserver"
            value={values.access}
            options={ACCESS_OPTIONS}
            onChange={(access) => set({ access })}
          />
          {values.online && live && values.access === 'link' ? (
            <GuestSwitch checked={values.guestAllowed} onChange={(guestAllowed) => set({ guestAllowed })} />
          ) : null}
          <CancelDeadlineField value={values.cancelDeadline} onChange={(cancelDeadline) => set({ cancelDeadline })} />
          <SwitchRow
            id="class-waitlist"
            label="Liste d’attente"
            hint="Place donnée au premier de la file jusqu’à 2 h avant."
            checked={values.waitlist}
            onChange={(waitlist) => set({ waitlist })}
          />
          <PaymentFields
            online={values.online}
            live={live}
            urlError={errors.paymentUrl}
            values={{
              price: values.price,
              url: values.paymentUrl,
              note: values.paymentNote,
              required: values.paymentRequired,
            }}
            onChange={({ price, url, note, required }) =>
              set({
                ...(price !== undefined && { price }),
                ...(url !== undefined && { paymentUrl: url }),
                ...(note !== undefined && { paymentNote: note }),
                ...(required !== undefined && { paymentRequired: required }),
              })
            }
          />
          <Field id="class-zone" label="Fuseau horaire">
            <ClassSelect
              id="class-zone"
              value={values.timeZone}
              onChange={(event) => set({ timeZone: event.target.value })}
            >
              {timeZones(values.timeZone).map((zone) => (
                <option key={zone} value={zone}>
                  {zone.replace(/_/g, ' ')}
                </option>
              ))}
            </ClassSelect>
          </Field>
        </CollapsibleContent>
      </Collapsible>
    </div>
  )
}

export function GuestSwitch({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <SwitchRow
      id="class-guests"
      label="Entrée sans compte"
      hint="Un prénom et un email suffisent pour réserver. Vous pouvez aussi faire entrer quelqu’un à la dernière minute."
      checked={checked}
      onChange={onChange}
    />
  )
}

export function CancelDeadlineField({
  value,
  onChange,
}: {
  value: number
  onChange: (minutes: number) => void
}) {
  return (
    <Field id="class-deadline" label="Annulation libre jusqu’à" hint="Ensuite, elle est notée « tardive ».">
      <ClassSelect id="class-deadline" value={value} onChange={(event) => onChange(Number(event.target.value))}>
        {CANCEL_DEADLINES.map((choice) => (
          <option key={choice.minutes} value={choice.minutes}>
            {choice.label}
          </option>
        ))}
      </ClassSelect>
    </Field>
  )
}
