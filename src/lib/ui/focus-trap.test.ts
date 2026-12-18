import { describe, expect, it } from 'vitest'

import { FOCUSABLE_SELECTOR, focusTrapTarget } from './focus-trap'

describe('FOCUSABLE_SELECTOR', () => {
  it('exclut de la tabulation chaque élément en tabindex="-1"', () => {
    for (const selector of FOCUSABLE_SELECTOR.split(',')) {
      expect(selector).toMatch(/:not\(\[tabindex="-1"\]\)$/)
    }
  })
})

describe('focusTrapTarget', () => {
  const items = ['a', 'b', 'c']

  it('laisse le navigateur avancer au milieu de la liste', () => {
    expect(focusTrapTarget(items, 'a', false)).toBeNull()
    expect(focusTrapTarget(items, 'b', false)).toBeNull()
    expect(focusTrapTarget(items, 'c', true)).toBeNull()
  })

  it('boucle du dernier au premier et inversement', () => {
    expect(focusTrapTarget(items, 'c', false)).toBe('a')
    expect(focusTrapTarget(items, 'a', true)).toBe('c')
  })

  it('ramène dans l’overlay un focus resté hors de la liste', () => {
    expect(focusTrapTarget(items, null, false)).toBe('a')
    expect(focusTrapTarget(items, 'conteneur', true)).toBe('c')
  })

  it('reste sur l’unique élément', () => {
    expect(focusTrapTarget(['seul'], 'seul', false)).toBe('seul')
    expect(focusTrapTarget(['seul'], 'seul', true)).toBe('seul')
  })

  it('ne fait rien sans élément focusable', () => {
    expect(focusTrapTarget([], null, false)).toBeNull()
  })
})
