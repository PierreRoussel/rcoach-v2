import { describe, expect, it } from 'vitest'

import { CATALOG_TEMPLATE_CAP_MESSAGE } from '@/lib/catalog/catalog-import-errors'
import {
  TEMPLATE_CREATE_SERVER_ERROR_MESSAGE,
  toTemplateCreateError,
} from '@/lib/workout/template-create-errors'

describe('toTemplateCreateError', () => {
  it('traduit le plafond gratuit et signale capReached', () => {
    const error = toTemplateCreateError(new Error('free_template_cap_reached'))
    expect(error.message).toBe(CATALOG_TEMPLATE_CAP_MESSAGE)
    expect(error.capReached).toBe(true)
  })

  it('remplace « database query error » par un message lisible', () => {
    const error = toTemplateCreateError({ message: 'database query error' })
    expect(error.message).toBe(TEMPLATE_CREATE_SERVER_ERROR_MESSAGE)
    expect(error.capReached).toBe(false)
  })

  it('garde le message d’origine sinon', () => {
    expect(toTemplateCreateError(new Error('Réseau indisponible')).message).toBe(
      'Réseau indisponible',
    )
  })

  it('a un message par défaut quand l’erreur est vide', () => {
    expect(toTemplateCreateError(new Error('')).message).toBe('Impossible de créer le modèle.')
  })
})
