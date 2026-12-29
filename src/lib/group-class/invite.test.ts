import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { agendaEvent } from '@/lib/group-class/agenda'
import { googleCalendarUrl, outlookCalendarUrl } from '@/lib/group-class/calendar-links'
import { buildMyBooking } from '@/lib/group-class/fixtures'
import {
  buildInvite,
  canHidePlace,
  inviteText,
  suggestInvitePhoto,
  type ClassInvite,
} from '@/lib/group-class/invite'

const booking = buildMyBooking()
const invite = (overrides: Partial<ClassInvite> = {}): ClassInvite => ({
  title: booking.title,
  coachName: 'Léa',
  token: 'jeton',
  sessionId: 'session',
  from: 'coach',
  slot: booking,
  ...overrides,
})

beforeEach(() => vi.stubEnv('VITE_PUBLIC_APP_URL', 'https://rcoach.fr'))
afterEach(() => vi.unstubAllEnvs())

describe('buildInvite', () => {
  it('donne la date, l’heure du lieu et le lien vers la séance', () => {
    expect(buildInvite(invite(), { showPlace: true })).toMatchObject({
      weekday: 'mardi',
      day: '12',
      month: 'janvier',
      place: 'Studio Rivage',
      coach: 'avec Léa',
      url: 'https://rcoach.fr/cours/jeton?seance=session',
    })
  })

  it('garde le « 1er » du mois', () => {
    const slot = { ...booking, starts_at: '2027-02-01T18:00:00Z', ends_at: '2027-02-01T19:00:00Z' }
    expect(buildInvite(invite({ slot }), { showPlace: true })).toMatchObject({ day: '1er', month: 'février' })
  })

  it('ne contient ni prix, ni places, ni lien de visio', () => {
    const slot = { ...booking, online: true, online_url: 'https://visio.example/secret', price_label: '12 €' }
    const text = JSON.stringify(buildInvite(invite({ slot }), { showPlace: true }))
    expect(text).not.toMatch(/12 €|secret|20 places|Rivage/)
    expect(text).toContain('En visio')
  })

  it('masque le lieu sur demande, et se rabat sur l’adresse sans nom de salle', () => {
    expect(buildInvite(invite(), { showPlace: false }).place).toBeNull()
    const slot = { ...booking, venue: ' ' }
    expect(buildInvite(invite({ slot }), { showPlace: true }).place).toBe('8 rue des Tanneurs, Lyon')
    expect(canHidePlace(invite({ slot: { ...booking, venue: '', venue_address: '' } }))).toBe(false)
    expect(canHidePlace(invite({ slot: { ...booking, online: true } }))).toBe(false)
  })

  it('n’écrit pas « avec Votre coach »', () => {
    expect(buildInvite(invite({ coachName: 'Votre coach' }), { showPlace: true }).coach).toBeNull()
    expect(buildInvite(invite({ coachName: '' }), { showPlace: true }).coach).toBeNull()
  })
})

it('le message change selon la personne qui invite', () => {
  expect(inviteText(invite())).toMatch(/^Cardio chorégraphié, mardi 12\sjanvier à 19\sh\. Réserve ta place : https/)
  expect(inviteText(invite({ from: 'participant' }))).toMatch(/^Je vais à « Cardio chorégraphié »/)
})

it('propose une photo d’après le titre', () => {
  expect(suggestInvitePhoto('Yoga du matin')).toBe('mobilite')
  expect(suggestInvitePhoto('Étirements doux')).toBe('mobilite')
  expect(suggestInvitePhoto('HIIT 30')).toBe('hiit')
  expect(suggestInvitePhoto('Renfo haltères')).toBe('musculation')
  expect(suggestInvitePhoto('Zumba')).toBe('cardio')
})

describe('liens d’agenda', () => {
  const event = agendaEvent(booking, { title: 'Abdos & co', coach_name: 'Léa' })

  it('préremplit Google Agenda en UTC', () => {
    const params = new URL(googleCalendarUrl(event)).searchParams
    expect(params.get('text')).toBe('Abdos & co')
    expect(params.get('dates')).toBe('20270112T180000Z/20270112T190000Z')
    expect(params.get('location')).toBe('Studio Rivage, 8 rue des Tanneurs, Lyon')
    expect(params.get('details')).toContain('/app/cours/session')
  })

  it('préremplit Outlook sans « + » à la place des espaces', () => {
    const url = outlookCalendarUrl(event)
    expect(url).not.toContain('+')
    const params = new URL(url).searchParams
    expect(params.get('subject')).toBe('Abdos & co')
    expect(params.get('startdt')).toBe('2027-01-12T18:00:00.000Z')
  })
})
