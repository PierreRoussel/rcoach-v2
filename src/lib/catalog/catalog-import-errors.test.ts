import { describe, expect, it } from 'vitest'

import {
  CATALOG_PREMIUM_REQUIRED_MESSAGE,
  CATALOG_TEMPLATE_CAP_MESSAGE,
  CatalogImportError,
  toCatalogImportError,
} from '@/lib/catalog/catalog-import-errors'

describe('toCatalogImportError', () => {
  it('flags the free template cap with a clear French message', () => {
    const error = toCatalogImportError(new Error('free_template_cap_reached'))
    expect(error).toBeInstanceOf(CatalogImportError)
    expect(error.capReached).toBe(true)
    expect(error.message).toBe(CATALOG_TEMPLATE_CAP_MESSAGE)
    expect(error.message).toContain('6 modèles')
  })

  it('flags premium-only templates', () => {
    const error = toCatalogImportError(new Error('catalog_template_premium_required'))
    expect(error.premiumRequired).toBe(true)
    expect(error.capReached).toBe(false)
    expect(error.message).toBe(CATALOG_PREMIUM_REQUIRED_MESSAGE)
  })

  it('maps unpublished templates and missing session', () => {
    expect(toCatalogImportError(new Error('catalog_template_not_found')).message).toMatch(
      /plus disponible/,
    )
    expect(toCatalogImportError(new Error('Not authenticated')).message).toMatch(/reconnectez-vous/)
    expect(toCatalogImportError(new Error('Not authenticated')).capReached).toBe(false)
  })

  it('hides raw database errors, keeps other messages, falls back on empty ones', () => {
    expect(toCatalogImportError(new Error('database query error')).message).toMatch(
      /erreur serveur/,
    )
    expect(toCatalogImportError(new Error('boom')).message).toBe('boom')
    expect(toCatalogImportError(new Error('')).message).toBe("Impossible d'ajouter le modèle.")
  })
})
