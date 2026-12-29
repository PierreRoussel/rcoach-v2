/** Emails des cours collectifs : contenu pur, à partir du texte figé dans la file. */
import {
  capitalize,
  formatDay,
  formatTime,
  formatTimeRange,
} from '../../src/lib/group-class/format.ts'
import { buildIcs } from '../../src/lib/group-class/ics.ts'

export type NotificationKind = 'booked' | 'promoted' | 'reminder' | 'changed' | 'cancelled' | 'removed'

export type NotificationItem = {
  session_id: string
  status: string
  title: string
  coach_name: string
  share_token: string
  starts_at: string
  ends_at: string
  time_zone: string
  previous_starts_at: string | null
  venue: string
  venue_address: string
  online: boolean
  /** Live dans RCoach. Absent des messages mis en file avant la migration. */
  live?: boolean
  price_label: string | null
  /** Absents des messages mis en file avant la migration des paiements. */
  payment_direct?: boolean
  payment_due?: boolean
  payment_url?: string | null
  payment_note?: string | null
  payment_required?: boolean
  cancel_reason: string | null
  free_cancel_until: string | null
}

export type GroupClassEmail = { subject: string; html: string; text: string; ics: string | null }

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Texte libre du coach dans un objet d'email : une ligne, bornée, sans lien. */
export function safeSubject(value: string): string {
  const text = value.replace(/\p{Cc}+/gu, ' ').replace(/\s+/g, ' ').trim()
  return /(https?:\/\/|www\.)/i.test(text) || !text ? 'Cours collectif' : text.slice(0, 80)
}

function place(item: NotificationItem): string {
  if (item.live) return 'En direct dans RCoach'
  if (item.online) return 'En visio (le lien est dans l’app)'
  return [item.venue, item.venue_address].filter(Boolean).join(', ')
}

function when(item: NotificationItem): string {
  return `${capitalize(formatDay(item.starts_at, item.time_zone, { year: true }))}, ${formatTimeRange(item.starts_at, item.ends_at, item.time_zone)}`
}

function intro(kind: NotificationKind, items: NotificationItem[]): { subject: string; title: string; lead: string[] } {
  const [first] = items
  const name = safeSubject(first.title)
  const day = formatDay(first.starts_at, first.time_zone)
  const many = items.length > 1
  const waiting = items.filter((item) => item.status === 'waitlisted')

  switch (kind) {
    case 'booked':
      if (waiting.length === items.length) {
        return {
          subject: `Liste d’attente : ${name}`,
          title: 'Tu es en liste d’attente',
          lead: ['Si une place se libère au moins 2 h avant le cours, elle est à toi et tu reçois un email.'],
        }
      }
      return {
        subject: many ? `${items.length} dates réservées : ${name}` : `Place réservée : ${name}, ${day}`,
        title: many ? 'Tes dates sont enregistrées' : 'Ta place est réservée',
        lead: waiting.length > 0 ? ['Certaines dates sont complètes : tu y es en liste d’attente.'] : [],
      }
    case 'promoted':
      return {
        subject: `Une place s’est libérée : ${name}, ${day}`,
        title: 'Une place s’est libérée, elle est à toi',
        lead: ['Si tu ne peux plus venir, annule vite : la place ira à la personne suivante.'],
      }
    case 'reminder':
      return { subject: `C’est bientôt : ${name}, ${day}`, title: 'Ton cours approche', lead: [] }
    case 'changed':
      return {
        subject: many ? `${name} : ${items.length} dates modifiées` : `${name} : changement pour le ${day}`,
        title: many ? 'Tes prochaines dates ont changé' : 'Ta séance a changé',
        lead: ['Si cela ne te va plus, tu peux annuler sans mention « tardive ».'],
      }
    case 'cancelled':
      return {
        subject: many ? `Dates annulées : ${name}` : `Séance annulée : ${name}, ${day}`,
        title: many ? 'Ces séances sont annulées' : 'Ta séance est annulée',
        lead: first.cancel_reason ? [`Motif : ${first.cancel_reason}`] : [],
      }
    case 'removed':
      return {
        subject: `Réservation retirée : ${name}, ${day}`,
        title: 'Ta réservation a été retirée',
        lead: [`${first.coach_name} a retiré ta réservation. Si c’est une erreur, contacte ton coach.`],
      }
  }
}

function describe(kind: NotificationKind, item: NotificationItem): string[] {
  const lines = [when(item)]
  if (kind === 'changed' && item.previous_starts_at) {
    lines.push(
      `Avant : ${formatDay(item.previous_starts_at, item.time_zone)} à ${formatTime(item.previous_starts_at, item.time_zone)}`,
    )
  }
  if (kind === 'cancelled' || kind === 'removed') return lines
  if (place(item)) lines.push(place(item))
  if (item.price_label) {
    lines.push(`${item.price_label}, ${item.online || item.payment_direct ? 'à régler directement au coach' : 'à régler sur place'}`)
  }
  if (item.payment_due) {
    if (item.payment_note) lines.push(`Paiement : ${item.payment_note}`)
    if (item.payment_url) lines.push(`Lien de paiement du coach : ${item.payment_url}`)
    if (item.online && item.payment_required) {
      lines.push(
        item.live
          ? 'Le live s’ouvre quand le coach a validé ton paiement.'
          : 'Le lien de la visio apparaît quand le coach a validé ton paiement.',
      )
    }
  }
  if (kind === 'booked' && item.status === 'waitlisted') lines.push('Liste d’attente')
  if (item.status === 'confirmed' && item.free_cancel_until && kind !== 'changed') {
    lines.push(
      `Annulation libre jusqu’au ${formatDay(item.free_cancel_until, item.time_zone)} à ${formatTime(item.free_cancel_until, item.time_zone)}`,
    )
  }
  return lines
}

export function buildGroupClassEmail(
  kind: NotificationKind,
  items: NotificationItem[],
  appOrigin: string,
  now: Date = new Date(),
  /** Sans compte : le lien personnel remplace la page de réservation. */
  guest: { token: string } | null = null,
): GroupClassEmail {
  const { subject, title, lead } = intro(kind, items)
  const [first] = items
  const closed = kind === 'cancelled' || kind === 'removed'
  // Après # : le jeton n'arrive jamais dans les journaux d'un serveur.
  const bookingUrl = (sessionId: string) =>
    guest ? `${appOrigin}/live/${sessionId}#i=${guest.token}` : `${appOrigin}/app/cours/${sessionId}`
  const url = !closed
    ? bookingUrl(first.session_id)
    : guest
      ? `${appOrigin}/cours/${first.share_token}`
      : `${appOrigin}/app/planning?filtre=cours`
  const action = !closed ? 'Voir ma réservation' : guest ? 'Voir les autres dates' : 'Ouvrir mon planning'
  const footer =
    guest
      ? 'Ce lien est personnel : il ouvre ta place, sans mot de passe. Ton prénom et ton email sont effacés 30 jours après le cours.'
      : kind === 'reminder'
      ? 'Tu peux couper ces rappels dans RCoach, sur la page de ta réservation.'
      : 'Tu reçois ce message parce que tu as réservé ce cours sur RCoach.'

  const blocks = items.map((item) => describe(kind, item))
  const text = [
    title,
    '',
    `${first.title}, avec ${first.coach_name}`,
    ...lead,
    '',
    ...blocks.flatMap((lines) => [...lines, '']),
    `${action} : ${url}`,
    '',
    footer,
  ].join('\n')

  const html = `<!doctype html><html lang="fr"><body style="margin:0;padding:24px 16px;background:#f2ecdf;font-family:Arial,sans-serif;color:#1a1b1f;">
<div style="max-width:480px;margin:0 auto;">
<p style="margin:0 0 16px;font-weight:bold;">RCoach</p>
<h1 style="margin:0 0 8px;font-size:24px;line-height:1.25;">${escapeHtml(title)}</h1>
<p style="margin:0 0 4px;font-size:16px;"><strong>${escapeHtml(first.title)}</strong>, avec ${escapeHtml(first.coach_name)}</p>
${lead.map((line) => `<p style="margin:0 0 4px;font-size:15px;line-height:1.5;">${escapeHtml(line)}</p>`).join('\n')}
${blocks
  .map(
    ([head, ...rest]) => `<div style="margin:16px 0;padding:16px 20px;border-radius:20px;background:#fffefb;font-size:15px;line-height:1.5;">
<strong${closed ? ' style="text-decoration:line-through;"' : ''}>${escapeHtml(head)}</strong>${rest.map((line) => `<br>${escapeHtml(line)}`).join('')}
</div>`,
  )
  .join('\n')}
<p style="margin:24px 0;"><a href="${escapeHtml(url)}" style="display:inline-block;padding:16px 28px;border-radius:28px;background:#d8b26e;color:#1a1b1f;text-decoration:none;font-weight:bold;">${action}</a></p>
<p style="margin:0;font-size:12px;line-height:1.5;color:#55524a;">${footer}</p>
</div></body></html>`

  const confirmed = closed ? [] : items.filter((item) => item.status === 'confirmed')
  const ics =
    confirmed.length === 0 || kind === 'reminder'
      ? null
      : buildIcs(
          confirmed.map((item) => ({
            sessionId: item.session_id,
            title: item.title,
            startsAt: item.starts_at,
            endsAt: item.ends_at,
            location: item.live ? place(item) : item.online ? 'En visio' : place(item),
            description: `Avec ${item.coach_name}. Réservation : ${bookingUrl(item.session_id)}`,
            url: bookingUrl(item.session_id),
          })),
          now,
        )

  return { subject, html, text, ics }
}
