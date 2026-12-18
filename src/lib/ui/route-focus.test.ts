import { describe, expect, it } from 'vitest'

import { selectSettledPathname, shouldFocusMainAfterNavigation } from './route-focus'

const body = { id: 'body' }
const input = { id: 'search' }
const navLink = { id: 'nav-link' }
const main = { contains: (node: unknown) => node === input }

describe('shouldFocusMainAfterNavigation', () => {
  it('reprend un focus perdu sur <body>', () => {
    expect(shouldFocusMainAfterNavigation({ activeElement: body, main, body })).toBe(true)
    expect(shouldFocusMainAfterNavigation({ activeElement: null, main, body })).toBe(true)
  })

  it('déplace le focus resté sur le lien de navigation', () => {
    expect(shouldFocusMainAfterNavigation({ activeElement: navLink, main, body })).toBe(true)
  })

  it('ne vole pas un focus déjà placé dans la page (autoFocus)', () => {
    expect(shouldFocusMainAfterNavigation({ activeElement: input, main, body })).toBe(false)
  })

  it('ne vole pas le focus d’un dialogue ouvert', () => {
    expect(
      shouldFocusMainAfterNavigation({ activeElement: navLink, main, body, activeInOverlay: true }),
    ).toBe(false)
  })
})

describe('selectSettledPathname', () => {
  it('suit la page résolue, pas la navigation en cours (chunk en chargement)', () => {
    expect(
      selectSettledPathname({
        location: { pathname: '/app/diet' },
        resolvedLocation: { pathname: '/app' },
      }),
    ).toBe('/app')
  })

  it('retombe sur location avant la première résolution', () => {
    expect(selectSettledPathname({ location: { pathname: '/app' } })).toBe('/app')
  })
})
