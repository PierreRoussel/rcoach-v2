import { describe, expect, it } from 'vitest'

import {
  parseRecapSearchFlag,
  resolveStoredRecapStatus,
  storedRecapErrorMessage,
} from './recap-history'

describe('parseRecapSearchFlag', () => {
  it('reconnaît les valeurs vraies', () => {
    for (const value of [1, '1', true, 'true']) {
      expect(parseRecapSearchFlag(value)).toBe(true)
    }
  })

  it('rejette le reste', () => {
    for (const value of [undefined, null, 0, '0', false, 'oui', {}]) {
      expect(parseRecapSearchFlag(value)).toBe(false)
    }
  })
})

describe('resolveStoredRecapStatus', () => {
  it('erreur prioritaire sur le chargement', () => {
    expect(resolveStoredRecapStatus({ historyLoading: true, historyError: new Error('x') })).toBe(
      'error',
    )
  })

  it('chargement puis prêt', () => {
    expect(resolveStoredRecapStatus({ historyLoading: true, historyError: null })).toBe('loading')
    expect(resolveStoredRecapStatus({ historyLoading: false, historyError: null })).toBe('ready')
  })
})

describe('storedRecapErrorMessage', () => {
  it('message français avec ou sans détail', () => {
    expect(storedRecapErrorMessage(new Error('réseau'))).toBe(
      'Impossible de charger le récap : réseau',
    )
    expect(storedRecapErrorMessage('?')).toBe('Impossible de charger le récap de cette séance.')
  })
})
