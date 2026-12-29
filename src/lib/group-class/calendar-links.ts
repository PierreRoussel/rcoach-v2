import type { IcsEvent } from '@/lib/group-class/ics'

/** « 20270112T180000Z » : format attendu par Google Agenda. */
const compactUtc = (iso: string) => new Date(iso).toISOString().replace(/[-:]|\.\d{3}/g, '')

/** Formulaire Google Agenda prérempli (l'app s'ouvre à la place du site sur Android). */
export function googleCalendarUrl(event: IcsEvent): string {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    dates: `${compactUtc(event.startsAt)}/${compactUtc(event.endsAt)}`,
    details: event.description,
    location: event.location,
  })
  return `https://calendar.google.com/calendar/render?${params}`
}

/** Formulaire Outlook.com prérempli. */
export function outlookCalendarUrl(event: IcsEvent): string {
  const params = new URLSearchParams({
    path: '/calendar/action/compose',
    rru: 'addevent',
    subject: event.title,
    startdt: new Date(event.startsAt).toISOString(),
    enddt: new Date(event.endsAt).toISOString(),
    body: event.description,
    location: event.location,
  })
  // Outlook affiche les « + » tels quels au lieu d'y lire des espaces.
  return `https://outlook.live.com/calendar/0/deeplink/compose?${params.toString().replaceAll('+', '%20')}`
}
