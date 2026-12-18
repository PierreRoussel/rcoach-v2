import { describe, expect, it, vi } from 'vitest'

import {
  classifyRouteError,
  isChunkLoadError,
  resolveErrorHomeTarget,
} from '@/lib/router/route-error'

describe('resolveErrorHomeTarget', () => {
  it('renvoie vers l’accueil de la section', () => {
    expect(resolveErrorHomeTarget('/coach/clients/1')).toBe('/coach')
    expect(resolveErrorHomeTarget('/coach')).toBe('/coach')
    expect(resolveErrorHomeTarget('/app/diet')).toBe('/app')
    expect(resolveErrorHomeTarget('/auth/verify')).toBe('/')
    expect(resolveErrorHomeTarget('/coaching')).toBe('/')
  })

  it('reste dans /app sur le shell Android hors coach', () => {
    expect(resolveErrorHomeTarget('/auth/verify', true)).toBe('/app')
    expect(resolveErrorHomeTarget('/coach/x', true)).toBe('/coach')
  })
})

describe('classifyRouteError', () => {
  it('détecte un chunk manquant après déploiement', () => {
    const error = new TypeError(
      'Failed to fetch dynamically imported module: https://x/assets/a.js',
    )
    expect(isChunkLoadError(error)).toBe(true)
    expect(classifyRouteError(error)).toBe('chunk')
  })

  it('détecte une feuille CSS de route disparue après déploiement (F5)', () => {
    const error = new Error('Unable to preload CSS for /assets/diet-Ab12.css')
    expect(isChunkLoadError(error)).toBe(true)
    expect(classifyRouteError(error)).toBe('chunk')
  })

  it('détecte une erreur réseau', () => {
    vi.stubGlobal('navigator', { onLine: true })
    expect(classifyRouteError(new TypeError('Failed to fetch'))).toBe('offline')
    vi.unstubAllGlobals()
  })

  it('classe le reste en générique', () => {
    vi.stubGlobal('navigator', { onLine: true })
    expect(classifyRouteError(new Error('boom'))).toBe('generic')
    expect(classifyRouteError(undefined)).toBe('generic')
    vi.unstubAllGlobals()
  })
})
