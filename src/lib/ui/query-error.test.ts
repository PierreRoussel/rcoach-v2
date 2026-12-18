import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  describeActionError,
  describeQueryError,
  isTechnicalErrorMessage,
} from '@/lib/ui/query-error'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('describeQueryError', () => {
  it('traduit une erreur réseau', () => {
    vi.stubGlobal('navigator', { onLine: true })
    expect(describeQueryError(new TypeError('Failed to fetch'))).toMatch(/^Connexion impossible/)
  })

  it('considère le hors-ligne comme une erreur réseau', () => {
    vi.stubGlobal('navigator', { onLine: false })
    expect(describeQueryError(new Error('boom'))).toMatch(/^Connexion impossible/)
  })

  it('masque le message technique et accepte un libellé métier', () => {
    vi.stubGlobal('navigator', { onLine: true })
    expect(describeQueryError(new Error('field "x" not found'))).toBe('Chargement impossible.')
    expect(describeQueryError(new Error('x'), 'Impossible de charger le catalogue.')).toBe(
      'Impossible de charger le catalogue.',
    )
  })
})

describe('describeActionError', () => {
  it('garde le message métier levé par l’app', () => {
    vi.stubGlobal('navigator', { onLine: true })
    expect(describeActionError(new Error('Modèle introuvable.'), 'Enregistrement impossible.')).toBe(
      'Modèle introuvable.',
    )
  })

  it('remplace les messages Hasura / GraphQL bruts par le libellé de repli', () => {
    vi.stubGlobal('navigator', { onLine: true })
    for (const raw of [
      'check constraint of an insert/update permission has failed',
      "field 'coach_notes' not found in type: 'workouts_set_input'",
      'Uniqueness violation. duplicate key value violates unique constraint "foods_pkey"',
      '{"errors":[{"message":"x"}]}',
      "Cannot read properties of undefined (reading 'id')",
    ]) {
      expect(describeActionError(new Error(raw), 'Enregistrement impossible.')).toBe(
        'Enregistrement impossible.',
      )
    }
  })

  it('traduit une coupure réseau et les valeurs non-Error', () => {
    vi.stubGlobal('navigator', { onLine: true })
    expect(describeActionError(new TypeError('Failed to fetch'), 'X')).toMatch(/^Connexion impossible/)
    expect(describeActionError('boom', 'Suppression impossible.')).toBe('Suppression impossible.')
  })

  it('considère un message vide comme technique', () => {
    expect(isTechnicalErrorMessage('  ')).toBe(true)
    expect(isTechnicalErrorMessage('Ce code a déjà été utilisé.')).toBe(false)
  })
})
