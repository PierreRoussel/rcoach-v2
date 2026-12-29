import { describe, expect, it, vi } from 'vitest'

import { buildGroupClassEmail, safeSubject, type NotificationItem } from './email'
import { readNotificationId, sendGroupClassEmail, sendPendingNotifications, type NotifyDeps } from './notify'

const item = (extra: Partial<NotificationItem> = {}): NotificationItem => ({
  session_id: 's1',
  status: 'confirmed',
  title: 'Cardio chorégraphié',
  coach_name: 'Léa',
  share_token: 'secret-token',
  starts_at: '2027-01-12T18:00:00Z',
  ends_at: '2027-01-12T19:00:00Z',
  time_zone: 'Europe/Paris',
  previous_starts_at: null,
  venue: 'Studio Rivage',
  venue_address: '8 rue des Tanneurs, Lyon',
  online: false,
  price_label: '12 €',
  cancel_reason: null,
  free_cancel_until: '2027-01-12T06:00:00Z',
  ...extra,
})
const plain = (text: string) => text.replace(/\u00a0/g, ' ')

describe('emails des cours collectifs', () => {
  it('confirme une place à l’heure du lieu, avec le fichier agenda', () => {
    const email = buildGroupClassEmail('booked', [item()], 'https://rcoach.fr')
    expect(plain(email.subject)).toBe('Place réservée : Cardio chorégraphié, mardi 12 janvier')
    expect(plain(email.text)).toContain('Mardi 12 janvier 2027, 19 h à 20 h')
    expect(plain(email.text)).toContain('Annulation libre jusqu’au mardi 12 janvier à 7 h')
    expect(email.text).toContain('https://rcoach.fr/app/cours/s1')
    expect(email.ics).toContain('DTSTART:20270112T180000Z')
  })

  it('regroupe plusieurs dates dans un seul message', () => {
    const email = buildGroupClassEmail(
      'changed',
      [item({ previous_starts_at: '2027-01-12T17:30:00Z' }), item({ session_id: 's2', starts_at: '2027-01-19T18:00:00Z' })],
      'https://rcoach.fr',
    )
    expect(email.subject).toContain('2 dates modifiées')
    expect(plain(email.text)).toContain('Avant : mardi 12 janvier à 18 h 30')
    expect(plain(email.text)).toContain('Mardi 19 janvier 2027')
  })

  it('n’écrit jamais le lien de visio et échappe les textes du coach', () => {
    const email = buildGroupClassEmail('booked', [item({ online: true, title: '<img src=x>' })], 'https://rcoach.fr')
    expect(plain(email.text)).toContain('En visio (le lien est dans l’app)')
    expect(email.html).not.toContain('<img')
    expect(safeSubject('Gagnez www.spam.example\nBcc: x')).toBe('Cours collectif')
  })

  it('live : ouvre RCoach, ou le lien personnel d’un invité après #', () => {
    const live = item({ online: true, live: true, venue: '', venue_address: '' })
    const member = buildGroupClassEmail('booked', [live], 'https://rcoach.fr')
    expect(member.text).toContain('En direct dans RCoach')
    expect(member.text).toContain('https://rcoach.fr/app/cours/s1')

    const guest = buildGroupClassEmail('booked', [live], 'https://rcoach.fr', undefined, { token: 'jeton' })
    expect(guest.text).toContain('https://rcoach.fr/live/s1#i=jeton')
    expect(guest.ics).toContain('/live/s1#i=jeton')
    expect(guest.text).not.toContain('/app/')
    expect(guest.text).toContain('effacés 30 jours après')

    const cancelled = buildGroupClassEmail('cancelled', [live], 'https://rcoach.fr', undefined, { token: 'jeton' })
    expect(cancelled.text).not.toContain('jeton')
    expect(cancelled.text).toContain('https://rcoach.fr/cours/secret-token')
  })

  it('donne le moyen de payer du coach tant que rien n’est réglé', () => {
    const due = { payment_direct: true, payment_due: true, payment_url: 'https://pay.example/?a=1&b=2', payment_note: 'Ou espèces' }
    const email = buildGroupClassEmail('booked', [item(due)], 'https://rcoach.fr')
    expect(plain(email.text)).toContain('12 €, à régler directement au coach')
    expect(email.text).toContain('Lien de paiement du coach : https://pay.example/?a=1&b=2')
    expect(email.text).toContain('Paiement : Ou espèces')
    expect(email.html).toContain('a=1&amp;b=2')
    const online = buildGroupClassEmail('booked', [item({ ...due, online: true, payment_required: true })], 'https://rcoach.fr')
    expect(online.text).toContain('quand le coach a validé ton paiement')
    const paid = buildGroupClassEmail('reminder', [item({ ...due, payment_due: false })], 'https://rcoach.fr')
    expect(paid.text).not.toContain('pay.example')
  })

  it('annonce la liste d’attente sans agenda, et l’annulation avec son motif', () => {
    const waiting = buildGroupClassEmail('booked', [item({ status: 'waitlisted' })], 'https://rcoach.fr')
    expect(waiting.subject).toContain('Liste d’attente')
    expect(waiting.ics).toBeNull()
    const cancelled = buildGroupClassEmail(
      'cancelled',
      [item({ status: 'cancelled_by_coach', cancel_reason: 'Studio en travaux' })],
      'https://rcoach.fr',
    )
    expect(cancelled.text).toContain('Motif : Studio en travaux')
    expect(cancelled.ics).toBeNull()
  })
})

describe('file d’envoi', () => {
  const config = { apiKey: 'k', from: 'RCoach <a@b.c>', appOrigin: 'https://rcoach.fr' }
  const row = { id: 'n1', user_id: 'u1', kind: 'booked' as const, payload: { items: [item()] }, dedupe_key: 'booked:u1' }
  const deps = (extra: Partial<NotifyDeps> = {}): NotifyDeps => ({
    config,
    claim: vi.fn().mockResolvedValueOnce([row]).mockResolvedValue([]),
    emailOf: vi.fn().mockResolvedValue('a@example.test'),
    send: vi.fn().mockResolvedValue(undefined),
    markSent: vi.fn().mockResolvedValue(undefined),
    log: vi.fn(),
    ...extra,
  })

  it('n’envoie rien sans ligne réservée, ni sans configuration', async () => {
    const empty = deps({ claim: vi.fn().mockResolvedValue([]) })
    expect(await sendPendingNotifications(empty, 'n1')).toEqual({ sent: 0, failed: 0 })
    expect(empty.send).not.toHaveBeenCalled()
    const off = deps({ config: null })
    await sendPendingNotifications(off, null)
    expect(off.claim).not.toHaveBeenCalled()
  })

  it('marque envoyé après l’envoi, jamais après un échec', async () => {
    const ok = deps()
    expect(await sendPendingNotifications(ok, 'n1')).toEqual({ sent: 1, failed: 0 })
    expect(ok.markSent).toHaveBeenCalledWith('n1')
    const ko = deps({ send: vi.fn().mockRejectedValue(new Error('500')) })
    expect(await sendPendingNotifications(ko, 'n1')).toEqual({ sent: 0, failed: 1 })
    expect(ko.markSent).not.toHaveBeenCalled()
  })

  it('transmet la clé d’idempotence et patiente quand le fournisseur sature', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response('', { status: 429 }))
      .mockResolvedValueOnce(new Response('{}', { status: 200 }))
    await sendGroupClassEmail(
      config,
      { to: 'a@example.test', subject: 's', html: 'h', text: 't', ics: 'BEGIN', dedupeKey: 'booked:u1' },
      fetchImpl,
      async () => {},
    )
    expect(fetchImpl).toHaveBeenCalledTimes(2)
    const [, init] = fetchImpl.mock.calls[1]
    expect(init.headers['Idempotency-Key']).toBe('booked:u1')
    expect(JSON.parse(init.body).attachments[0].filename).toBe('cours.ics')
  })

  it('distingue l’event trigger de la tâche planifiée', () => {
    expect(readNotificationId({ event: { data: { new: { id: 'n1' } } } })).toBe('n1')
    expect(readNotificationId({ payload: {} })).toBeNull()
  })
})
