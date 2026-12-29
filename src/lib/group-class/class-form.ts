import { buildProgramTemplateSnapshot } from '@/lib/coach/program-snapshot'
import type { WorkoutTemplate } from '@/lib/graphql/operations'
import { localDateKey, localTimeKey } from '@/lib/group-class/format'
import { deviceTimeZone, formatDuration } from '@/lib/group-class/labels'
import { paymentUrlError } from '@/lib/group-class/payment'
import { isoWeekday, weeklyDates } from '@/lib/group-class/recurrence'
import type { GroupClassAccess, GroupClassLevel, PublishInput } from '@/lib/group-class/types'

export type ClassFormValues = {
  templateId: string
  title: string
  description: string
  level: GroupClassLevel | null
  date: string
  time: string
  duration: number
  capacity: number
  venue: string
  address: string
  online: boolean
  /** Live dans RCoach plutôt que le lien du coach. Sans effet sur place. */
  live: boolean
  guestAllowed: boolean
  onlineUrl: string
  weekly: boolean
  weekdays: number[]
  count: number
  access: GroupClassAccess
  cancelDeadline: number
  waitlist: boolean
  price: string
  paymentUrl: string
  paymentNote: string
  paymentRequired: boolean
  timeZone: string
}

export type ClassFormErrors = Partial<Record<keyof ClassFormValues, string>>

export const DURATION_CHOICES = [15, 20, 30, 45, 50, 60, 75, 90, 120, 150, 180, 240]

export const LIVE_MAX_CAPACITY = 50
export const LIVE_CAPACITY_ERROR = 'Un live accueille 50 personnes au plus.'

export const CANCEL_DEADLINES = [
  { minutes: 0, label: 'Le début du cours' },
  { minutes: 120, label: '2 h avant' },
  { minutes: 360, label: '6 h avant' },
  { minutes: 720, label: '12 h avant' },
  { minutes: 1440, label: '24 h avant' },
  { minutes: 2880, label: '48 h avant' },
]

export function cancelDeadlineLabel(minutes: number): string {
  return CANCEL_DEADLINES.find((choice) => choice.minutes === minutes)?.label ?? `${formatDuration(minutes)} avant`
}

export function emptyClassForm(): ClassFormValues {
  return {
    templateId: '',
    title: '',
    description: '',
    level: 'all',
    date: '',
    time: '19:00',
    duration: 60,
    capacity: 20,
    venue: '',
    address: '',
    online: false,
    live: true,
    guestAllowed: true,
    onlineUrl: '',
    weekly: false,
    weekdays: [],
    count: 12,
    access: 'link',
    cancelDeadline: 720,
    waitlist: true,
    price: '',
    paymentUrl: '',
    paymentNote: '',
    paymentRequired: false,
    timeZone: deviceTimeZone(),
  }
}

export function classFormDates(values: ClassFormValues): string[] {
  if (!values.weekly) return isoWeekday(values.date) ? [values.date] : []
  return weeklyDates(values.date, values.weekdays, values.count)
}

export function isUpcoming(date: string, time: string, timeZone: string, now: Date): boolean {
  const iso = now.toISOString()
  return `${date} ${time}` > `${localDateKey(iso, timeZone)} ${localTimeKey(iso, timeZone)}`
}

export function onlineUrlError(url: string): string | null {
  if (!url.trim()) return 'Collez le lien de votre visio.'
  return /^https:\/\/\S+$/.test(url.trim()) ? null : 'Le lien doit commencer par https://.'
}

/** Messages du cockpit (vouvoiement). La base refait les mêmes contrôles. */
export function validateClassForm(values: ClassFormValues, now = new Date()): ClassFormErrors {
  const errors: ClassFormErrors = {}
  if (!values.title.trim()) errors.title = 'Le titre est obligatoire.'
  if (!isoWeekday(values.date)) errors.date = 'Choisissez une date.'
  if (!/^\d{2}:\d{2}$/.test(values.time)) errors.time = 'Choisissez une heure.'
  if (values.weekly && values.weekdays.length === 0) errors.weekdays = 'Choisissez au moins un jour.'
  const [first] = classFormDates(values)
  if (!errors.date && !errors.time && first && !isUpcoming(first, values.time, values.timeZone, now)) {
    errors.date = 'Choisissez une date à venir.'
  }
  if (values.capacity < 1 || values.capacity > 200) errors.capacity = 'De 1 à 200 places.'
  if (values.online && values.live) {
    if (values.capacity > LIVE_MAX_CAPACITY) errors.capacity = LIVE_CAPACITY_ERROR
  } else if (values.online) {
    const error = onlineUrlError(values.onlineUrl)
    if (error) errors.onlineUrl = error
  } else if (!values.venue.trim()) {
    errors.venue = 'Indiquez où se passe le cours.'
  }
  const paymentError = paymentUrlError(values.paymentUrl)
  if (paymentError) errors.paymentUrl = paymentError
  return errors
}

export function toPublishInput(
  values: ClassFormValues,
  template: WorkoutTemplate | undefined,
): PublishInput {
  const live = values.online && values.live
  return {
    title: values.title.trim(),
    description: values.description.trim(),
    level: values.level,
    access: values.access,
    dates: classFormDates(values),
    local_time: values.time,
    duration_minutes: values.duration,
    time_zone: values.timeZone,
    capacity: values.capacity,
    venue: values.online ? '' : values.venue.trim(),
    venue_address: values.online ? '' : values.address.trim(),
    online_url: values.online && !live ? values.onlineUrl.trim() : null,
    live,
    guest_allowed: values.guestAllowed,
    workout_template_id: template?.id ?? null,
    content_snapshot: template ? buildProgramTemplateSnapshot(template) : null,
    cancel_deadline_minutes: values.cancelDeadline,
    waitlist_enabled: values.waitlist,
    price_label: values.price.trim() || null,
    payment_url: values.paymentUrl.trim() || null,
    payment_note: values.paymentNote.trim() || null,
    payment_required: values.online && values.paymentRequired,
  }
}

/** Le modèle préremplit le titre, et la durée quand elle est connue (EMOM). */
export function applyTemplate(
  values: ClassFormValues,
  template: WorkoutTemplate | undefined,
  previousName: string | undefined,
): ClassFormValues {
  if (!template) return { ...values, templateId: '' }
  const minutes = template.session_mode === 'emom' ? template.emom_total_minutes : null
  const duration = minutes
    ? (DURATION_CHOICES.find((choice) => choice >= minutes) ?? values.duration)
    : values.duration
  const keepsTitle = values.title.trim() && values.title !== previousName
  return {
    ...values,
    templateId: template.id,
    title: keepsTitle ? values.title : template.name,
    duration,
  }
}
