import { afterEach, describe, expect, it, vi } from 'vitest'

import { describeQueryError } from '@/lib/ui/query-error'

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
