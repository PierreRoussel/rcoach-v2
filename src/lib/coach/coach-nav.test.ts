import { describe, expect, it } from 'vitest'

import { COACH_MOBILE_NAV_ITEMS, COACH_NAV_ITEMS, coachDocumentTitle, isCoachNavItemActive } from './coach-nav'

describe('COACH_NAV_ITEMS', () => {
  it('utilise des libellés français', () => {
    expect(COACH_NAV_ITEMS.map((item) => item.label)).toEqual([
      'Tableau de bord',
      'Fil d’actualité',
      'Clients',
      'Bilans de la semaine',
      'Programmes',
      'Cours',
      'Statistiques',
    ])
  })
})

describe('COACH_MOBILE_NAV_ITEMS', () => {
  it('garde 4 onglets : les bilans passent par Clients', () => {
    expect(COACH_MOBILE_NAV_ITEMS.map((item) => item.id)).toEqual(['dashboard', 'clients', 'programs', 'analytics'])
  })
})

describe('isCoachNavItemActive', () => {
  it('marque les bilans dans la sidebar et Clients dans la barre du bas', () => {
    expect(isCoachNavItemActive('/coach/reviews', 'reviews')).toBe(true)
    expect(isCoachNavItemActive('/coach/reviews', 'clients')).toBe(false)
    expect(isCoachNavItemActive('/coach/reviews/', 'clients', { mergedAdmin: true })).toBe(true)
    expect(isCoachNavItemActive('/coach/clients', 'reviews')).toBe(false)
  })

  it('marque les cours dans la sidebar et Programmes dans la barre du bas', () => {
    expect(isCoachNavItemActive('/coach/classes/new', 'classes')).toBe(true)
    expect(isCoachNavItemActive('/coach/classes/new', 'programs')).toBe(false)
    expect(isCoachNavItemActive('/coach/classes/new', 'programs', { mergedAdmin: true })).toBe(true)
  })

  it('ne marque le tableau de bord que sur /coach', () => {
    expect(isCoachNavItemActive('/coach', 'dashboard')).toBe(true)
    expect(isCoachNavItemActive('/coach/', 'dashboard')).toBe(true)
    expect(isCoachNavItemActive('/coach/clients', 'dashboard')).toBe(false)
  })

  it('marque le fil dans la sidebar et Accueil dans la barre du bas', () => {
    expect(isCoachNavItemActive('/coach/activity', 'activity')).toBe(true)
    expect(isCoachNavItemActive('/coach/activity', 'dashboard')).toBe(false)
    expect(isCoachNavItemActive('/coach/activity', 'dashboard', { mergedAdmin: true })).toBe(true)
  })

  it('rattache les sous-pages à leur section', () => {
    expect(isCoachNavItemActive('/coach/clients/abc/workouts/def', 'clients')).toBe(true)
    expect(isCoachNavItemActive('/coach/prescriptions/abc', 'programs')).toBe(true)
    expect(isCoachNavItemActive('/coach/programs/abc/analytics?x=1', 'programs')).toBe(true)
    expect(isCoachNavItemActive('/coach/programs/abc/analytics', 'analytics')).toBe(false)
    expect(isCoachNavItemActive('/coach/clientsx', 'clients')).toBe(false)
  })

  it('fusionne les pages admin sur mobile seulement', () => {
    expect(isCoachNavItemActive('/coach/validate-product-renames', 'admin')).toBe(false)
    expect(
      isCoachNavItemActive('/coach/validate-product-renames', 'admin', { mergedAdmin: true }),
    ).toBe(true)
    expect(isCoachNavItemActive('/coach/validate-product-renames', 'renames')).toBe(true)
  })
})

describe('coachDocumentTitle', () => {
  it('préfixe le titre de la page', () => {
    expect(coachDocumentTitle('Clients')).toBe('Clients · Espace coach — RCoach')
  })

  it('retombe sur le titre de l’espace sans titre de page', () => {
    expect(coachDocumentTitle('  ')).toBe('Espace coach — RCoach')
    expect(coachDocumentTitle(null)).toBe('Espace coach — RCoach')
  })
})
