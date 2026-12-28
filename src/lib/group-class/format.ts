/**
 * Dates et heures des cours collectifs, toujours à l'heure du lieu.
 * Aussi chargé par les functions Nhost : ni alias « @/ », ni dépendance.
 */

/** Espace insécable : « 19 h » ne se coupe jamais. */
const NBSP = '\u00a0'

function parts(iso: string, timeZone: string, options: Intl.DateTimeFormatOptions) {
  const list = new Intl.DateTimeFormat('fr-FR', { timeZone, ...options }).formatToParts(new Date(iso))
  return (type: Intl.DateTimeFormatPartTypes) => list.find((part) => part.type === type)?.value ?? ''
}

/** « 2027-01-12 » à l'heure du lieu. */
export function localDateKey(iso: string, timeZone: string): string {
  const get = parts(iso, timeZone, { year: 'numeric', month: '2-digit', day: '2-digit' })
  return `${get('year')}-${get('month')}-${get('day')}`
}

/** « 19:00 » à l'heure du lieu. */
export function localTimeKey(iso: string, timeZone: string): string {
  const get = parts(iso, timeZone, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  return `${get('hour')}:${get('minute')}`
}

/** « 19:00 » → « 19 h », « 18:05 » → « 18 h 05 ». */
export function formatClock(time: string): string {
  const [hour, minute] = time.split(':')
  return minute === '00' ? `${Number(hour)}${NBSP}h` : `${Number(hour)}${NBSP}h${NBSP}${minute}`
}

export function formatTime(iso: string, timeZone: string): string {
  return formatClock(localTimeKey(iso, timeZone))
}

/** « 19 h à 20 h ». */
export function formatTimeRange(startsAt: string, endsAt: string, timeZone: string): string {
  return `${formatTime(startsAt, timeZone)} à ${formatTime(endsAt, timeZone)}`
}

/** « mardi 12 janvier », ou « mardi 12 janvier 2027 ». */
export function formatDay(iso: string, timeZone: string, options: { year?: boolean } = {}): string {
  const get = parts(iso, timeZone, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const day = get('day') === '1' ? '1er' : get('day')
  return `${get('weekday')} ${day}${NBSP}${get('month')}${options.year ? ` ${get('year')}` : ''}`
}

/** « 12 janvier ». */
export function formatDayShort(iso: string, timeZone: string): string {
  return formatDay(iso, timeZone).split(' ').slice(1).join(' ')
}

export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export function durationMinutes(startsAt: string, endsAt: string): number {
  return Math.round((Date.parse(endsAt) - Date.parse(startsAt)) / 60_000)
}

/** « Europe/Paris » → « heure de Paris ». Vide si le fuseau donne la même heure que celui de l'appareil. */
export function timeZoneNote(iso: string, timeZone: string, deviceZone: string): string {
  const same =
    localTimeKey(iso, timeZone) === localTimeKey(iso, deviceZone) &&
    localDateKey(iso, timeZone) === localDateKey(iso, deviceZone)
  if (same) return ''
  const city = timeZone.split('/').at(-1)?.replace(/_/g, ' ') ?? timeZone
  return `heure de ${city}`
}
