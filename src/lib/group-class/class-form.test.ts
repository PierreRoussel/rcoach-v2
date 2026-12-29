import { describe, expect, it } from 'vitest'

import { applyTemplate, classFormDates, emptyClassForm, toPublishInput, validateClassForm } from '@/lib/group-class/class-form'
import type { WorkoutTemplate } from '@/lib/graphql/operations'

const now = new Date('2027-01-12T17:30:00Z')
const valid = {
  ...emptyClassForm(),
  title: 'Cardio',
  date: '2027-01-12',
  time: '19:00',
  venue: 'Studio Rivage',
  timeZone: 'Europe/Paris',
}
const template = {
  id: 'modele',
  name: 'Cardio, 3 blocs',
  session_mode: 'emom',
  emom_total_minutes: 40,
  workout_template_exercises: [],
} as unknown as WorkoutTemplate

describe('validateClassForm', () => {
  it('accepte un cours plus tard dans la journée, refuse une heure passée à l’heure du lieu', () => {
    expect(validateClassForm(valid, now)).toEqual({})
    expect(validateClassForm({ ...valid, time: '18:15' }, now).date).toBe('Choisissez une date à venir.')
    // 19 h à New York n'est pas encore passé, même si c'est le cas à Paris.
    expect(validateClassForm({ ...valid, time: '18:15', timeZone: 'America/New_York' }, now)).toEqual({})
  })

  it('nomme chaque champ à corriger', () => {
    const errors = validateClassForm({ ...emptyClassForm(), weekly: true, online: true, onlineUrl: 'http://x' }, now)
    expect(Object.keys(errors).sort()).toEqual(['date', 'onlineUrl', 'title', 'weekdays'])
    expect(validateClassForm({ ...valid, venue: ' ' }, now).venue).toBeTruthy()
  })
})

describe('publication', () => {
  it('ne mélange jamais lieu et visio', () => {
    const input = toPublishInput({ ...valid, online: true, onlineUrl: 'https://visio.test/a' }, undefined)
    expect(input).toMatchObject({ venue: '', online_url: 'https://visio.test/a', content_snapshot: null })
  })

  it('contrôle le lien de paiement et ne ferme l’accès qu’à une visio', () => {
    expect(validateClassForm({ ...valid, paymentUrl: 'http://paypal.me/lea' }, now).paymentUrl).toBeTruthy()
    const paid = { ...valid, paymentUrl: ' https://paypal.me/lea ', paymentRequired: true }
    expect(validateClassForm(paid, now)).toEqual({})
    expect(toPublishInput(paid, undefined)).toMatchObject({
      payment_url: 'https://paypal.me/lea',
      payment_note: null,
      payment_required: false,
    })
    expect(toPublishInput({ ...paid, online: true }, undefined).payment_required).toBe(true)
  })

  it('compte une seule date sans répétition', () => {
    expect(classFormDates(valid)).toEqual(['2027-01-12'])
    expect(classFormDates({ ...valid, weekly: true, weekdays: [2], count: 3 })).toHaveLength(3)
  })
})

describe('applyTemplate', () => {
  it('préremplit titre et durée sans écraser un titre saisi', () => {
    expect(applyTemplate(emptyClassForm(), template, undefined)).toMatchObject({
      title: 'Cardio, 3 blocs',
      duration: 45,
    })
    expect(applyTemplate(valid, template, undefined).title).toBe('Cardio')
  })
})
