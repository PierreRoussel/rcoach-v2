import { describe, expect, it } from 'vitest'

import {
  MAIN_NAV_ITEMS,
  getActiveMainNavItemId,
  isMainNavItemActive,
  isSocialHomePath,
  parseSocialTab,
} from '@/lib/app/main-nav'

describe('main-nav', () => {
  it('Social s’ouvre sur le fil, « Mon cercle » sur demande', () => {
    expect(parseSocialTab(undefined)).toBe('fil')
    expect(parseSocialTab('inconnu')).toBe('fil')
    expect(parseSocialTab('cercle')).toBe('cercle')
  })

  it('remplace l’onglet Profil par Social', () => {
    expect(MAIN_NAV_ITEMS.map((item) => item.label)).toEqual([
      'Home',
      'Séances',
      'Diète',
      'Social',
    ])
    expect(MAIN_NAV_ITEMS.some((item) => item.to.startsWith('/app/profile'))).toBe(false)
  })

  it('résout l’onglet actif selon le chemin', () => {
    expect(getActiveMainNavItemId('/app')).toBe('home')
    expect(getActiveMainNavItemId('/app/')).toBe('home')
    expect(getActiveMainNavItemId('/app/sessions')).toBe('sessions')
    expect(getActiveMainNavItemId('/app/stats/exercises/abc')).toBe('sessions')
    expect(getActiveMainNavItemId('/app/week-recap?week=2026-12-21')).toBe('sessions')
    expect(getActiveMainNavItemId('/app/diet/add')).toBe('diet')
    expect(getActiveMainNavItemId('/app/friends')).toBe('social')
    expect(getActiveMainNavItemId('/app/friends/123')).toBe('social')
    expect(getActiveMainNavItemId('/app/friends?tab=x')).toBe('social')
  })

  it('ne met aucun onglet en avant sur le profil', () => {
    expect(getActiveMainNavItemId('/app/profile')).toBeNull()
    expect(getActiveMainNavItemId('/app/profile/settings')).toBeNull()
    expect(isMainNavItemActive('/app/profile', 'home')).toBe(false)
    expect(isMainNavItemActive('/app/planning', 'home')).toBe(false)
  })

  it('distingue la page Social de la fiche ami', () => {
    expect(isSocialHomePath('/app/friends')).toBe(true)
    expect(isSocialHomePath('/app/friends/')).toBe(true)
    expect(isSocialHomePath('/app/friends/123')).toBe(false)
    expect(isSocialHomePath('/app/profile')).toBe(false)
  })
})
