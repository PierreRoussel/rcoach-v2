import { describe, expect, it } from 'vitest'

import {
  CAMERA_PERMISSION_DENIED_MESSAGE,
  mapPwaCameraError,
} from '@/lib/nutrition/pwa-barcode-scanner'

function namedError(name: string, message = '') {
  const error = new Error(message)
  error.name = name
  return error
}

describe('mapPwaCameraError', () => {
  it('guide vers les réglages si la permission est refusée', () => {
    expect(mapPwaCameraError(namedError('NotAllowedError'))).toBe(
      CAMERA_PERMISSION_DENIED_MESSAGE,
    )
    expect(CAMERA_PERMISSION_DENIED_MESSAGE).toContain('réglages')
  })

  it('accepte un objet DOMException-like sans héritage Error', () => {
    expect(mapPwaCameraError({ name: 'NotFoundError' })).toBe(
      'Aucune caméra disponible sur cet appareil.',
    )
  })

  it('caméra occupée', () => {
    expect(mapPwaCameraError(namedError('NotReadableError'))).toBe(
      'La caméra est déjà utilisée par une autre application.',
    )
  })

  it('repli sur le message ou un texte FR accentué', () => {
    expect(mapPwaCameraError(new Error('Scanner non disponible sur ce navigateur.'))).toBe(
      'Scanner non disponible sur ce navigateur.',
    )
    expect(mapPwaCameraError('x')).toBe("Impossible d'ouvrir la caméra.")
  })
})
