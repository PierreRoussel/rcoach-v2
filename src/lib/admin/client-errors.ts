import { z } from 'zod'

import { CLIENT_ERROR_PLATFORMS, CLIENT_ERROR_SOURCES } from '@/lib/monitoring/client-error'

export const clientErrorsSchema = z.array(
  z.object({
    fingerprint: z.string(),
    platform: z.enum(CLIENT_ERROR_PLATFORMS),
    source: z.enum(CLIENT_ERROR_SOURCES),
    message: z.string(),
    stack: z.string(),
    route: z.string(),
    app_version: z.string(),
    count: z.number(),
    first_seen_at: z.string(),
    last_seen_at: z.string(),
  }),
)

export type ClientErrorEntry = z.infer<typeof clientErrorsSchema>[number]

const dateTime = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Paris',
})

/** « Android 1.3.1 · /app/workout/active · 3 fois · du 27/12 08:00 au 28/12 10:00 » */
export function describeClientError(entry: ClientErrorEntry): string {
  const first = dateTime.format(new Date(entry.first_seen_at))
  const last = dateTime.format(new Date(entry.last_seen_at))
  return [
    [entry.platform === 'android' ? 'Android' : 'Web', entry.app_version].filter(Boolean).join(' '),
    entry.route,
    `${entry.count} fois`,
    first === last ? `le ${last}` : `du ${first} au ${last}`,
  ]
    .filter(Boolean)
    .join(' · ')
}
