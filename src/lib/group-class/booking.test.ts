import { describe, expect, it } from 'vitest'

import {
  bookingsAwaitingHeartRate,
  checkInState,
  findOverlap,
  homeCards,
  isLateCancel,
  promotionLimitLabel,
} from '@/lib/group-class/booking'
import { buildMyBooking } from '@/lib/group-class/fixtures'
import { checkInTokenFromScan, checkInUrl } from '@/lib/group-class/urls'

const at = (iso: string) => Date.parse(iso)

describe('annulation et promotion', () => {
  it('est tardive seulement après la limite, et jamais en liste d’attente', () => {
    const booking = buildMyBooking()
    expect(isLateCancel(booking, at('2027-01-12T05:59:00Z'))).toBe(false)
    expect(isLateCancel(booking, at('2027-01-12T06:01:00Z'))).toBe(true)
    expect(isLateCancel({ ...booking, my_status: 'waitlisted' }, at('2027-01-12T10:00:00Z'))).toBe(false)
  })

  it('annonce la fin des promotions à l’heure du lieu', () => {
    expect(promotionLimitLabel(buildMyBooking())).toBe('mardi 17\u00a0h')
  })
})

describe('checkInState', () => {
  it('ouvre 30 min avant et ferme 48 h après la fin', () => {
    const session = buildMyBooking()
    expect(checkInState(session, at('2027-01-12T17:29:00Z'))).toBe('early')
    expect(checkInState(session, at('2027-01-12T17:30:00Z'))).toBe('open')
    expect(checkInState(session, at('2027-01-14T19:00:00Z'))).toBe('open')
    expect(checkInState(session, at('2027-01-14T19:01:00Z'))).toBe('closed')
  })
})

describe('findOverlap', () => {
  it('mesure le chevauchement avec une autre réservation active', () => {
    const yoga = buildMyBooking({
      id: 'yoga',
      starts_at: '2027-01-12T17:30:00Z',
      ends_at: '2027-01-12T18:30:00Z',
    })
    expect(findOverlap([yoga], buildMyBooking())?.minutes).toBe(30)
    expect(findOverlap([{ ...yoga, my_status: 'cancelled_by_user' }], buildMyBooking())).toBeNull()
    expect(findOverlap([buildMyBooking()], buildMyBooking())).toBeNull()
  })
})

describe('homeCards', () => {
  it('montre le cours du jour, puis « Tu y étais ? » une fois le cours fini', () => {
    const booking = buildMyBooking()
    expect(homeCards([booking], at('2027-01-12T10:00:00Z')).map((card) => card.kind)).toEqual(['today'])
    expect(homeCards([booking], at('2027-01-13T10:00:00Z')).map((card) => card.kind)).toEqual(['question'])
    expect(homeCards([booking], at('2027-01-20T10:00:00Z'))).toEqual([])
  })

  it('annonce la séance ajoutée tant que le récap n’a pas été ouvert', () => {
    const added = buildMyBooking({
      attendance: 'present',
      workout: {
        id: 'w',
        auto: true,
        started_at: '2027-01-12T18:00:00Z',
        ended_at: '2027-01-12T19:00:00Z',
        has_heart_rate: false,
      },
    })
    const now = at('2027-01-13T10:00:00Z')
    expect(homeCards([added], now).map((card) => card.kind)).toEqual(['added'])
    expect(homeCards([{ ...added, recap_opened: true }], now)).toEqual([])
    const candidate = { id: 'm', title: 'Cardio', started_at: '2027-01-12T11:00:00Z' }
    expect(homeCards([{ ...added, merge_candidate: candidate }], now)[0].kind).toBe('merge')
    expect(bookingsAwaitingHeartRate([added], now)).toHaveLength(1)
    expect(bookingsAwaitingHeartRate([added], at('2027-01-20T10:00:00Z'))).toHaveLength(0)
  })

  it('signale une séance annulée ou déplacée jusqu’à ce qu’elle soit lue', () => {
    const now = at('2027-01-10T10:00:00Z')
    const cancelled = buildMyBooking({ status: 'cancelled', my_status: 'cancelled_by_coach' })
    expect(homeCards([cancelled], now)[0].kind).toBe('cancelled')
    expect(homeCards([cancelled], now, () => true)).toEqual([])
    const changed = buildMyBooking({ changed_at: '2027-01-09T10:00:00Z' })
    expect(homeCards([changed], now)[0].kind).toBe('changed')
  })
})

describe('QR code', () => {
  it('relit son propre lien et ignore les autres', () => {
    expect(checkInTokenFromScan(checkInUrl('AbC-_1234567890x'))).toBe('AbC-_1234567890x')
    expect(checkInTokenFromScan('https://exemple.fr/menu')).toBeNull()
    expect(checkInTokenFromScan('3017620422003')).toBeNull()
  })
})
