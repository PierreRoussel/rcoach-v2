/** Fichier agenda (RFC 5545). Aussi chargé par les functions Nhost : ni alias « @/ », ni dépendance. */

export type IcsEvent = {
  sessionId: string
  title: string
  startsAt: string
  endsAt: string
  location: string
  description: string
  url: string
}

function utcStamp(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

function escapeText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/([;,])/g, '\\$1')
}

/** Lignes de 75 octets au plus, sans couper un caractère accentué. */
function fold(line: string): string {
  const encoder = new TextEncoder()
  const out: string[] = []
  let current = ''
  let size = 0
  for (const char of line) {
    const bytes = encoder.encode(char).length
    if (size + bytes > 74) {
      out.push(current)
      current = ' '
      size = 1
    }
    current += char
    size += bytes
  }
  out.push(current)
  return out.join('\r\n')
}

/** Même UID par séance : réimporter après un changement d'horaire met l'événement à jour. */
export function buildIcs(events: IcsEvent[], now: Date = new Date()): string {
  const stamp = utcStamp(now.toISOString())
  const sequence = Math.floor(now.getTime() / 60_000) - 29_000_000
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//RCoach//Cours//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH']
  for (const event of events) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${event.sessionId}@rcoach.fr`,
      `DTSTAMP:${stamp}`,
      `SEQUENCE:${Math.max(0, sequence)}`,
      `DTSTART:${utcStamp(event.startsAt)}`,
      `DTEND:${utcStamp(event.endsAt)}`,
      `SUMMARY:${escapeText(event.title)}`,
      ...(event.location ? [`LOCATION:${escapeText(event.location)}`] : []),
      `DESCRIPTION:${escapeText(event.description)}`,
      `URL:${event.url}`,
      'END:VEVENT',
    )
  }
  lines.push('END:VCALENDAR')
  return `${lines.map(fold).join('\r\n')}\r\n`
}
