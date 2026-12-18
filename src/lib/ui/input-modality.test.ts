import { describe, expect, it } from 'vitest'

import { getLastInputModality, isKeyboardNavigationEvent } from './input-modality'

describe('isKeyboardNavigationEvent', () => {
  it('reconnaît les touches de navigation', () => {
    expect(isKeyboardNavigationEvent({ key: 'Tab' })).toBe(true)
    expect(isKeyboardNavigationEvent({ key: 'Escape' })).toBe(true)
    expect(isKeyboardNavigationEvent({ key: 'Enter' })).toBe(true)
    expect(isKeyboardNavigationEvent({ key: 'ArrowDown' })).toBe(true)
  })

  it('ignore les modificateurs seuls et les raccourcis', () => {
    expect(isKeyboardNavigationEvent({ key: 'Shift' })).toBe(false)
    expect(isKeyboardNavigationEvent({ key: 'c', ctrlKey: true })).toBe(false)
    expect(isKeyboardNavigationEvent({ key: 'Tab', metaKey: true })).toBe(false)
  })
})

describe('isKeyboardNavigationEvent — saisie et clavier virtuel (F3)', () => {
  it('ignore la saisie de texte', () => {
    expect(isKeyboardNavigationEvent({ key: 'a' })).toBe(false)
    expect(isKeyboardNavigationEvent({ key: 'Backspace' })).toBe(false)
  })

  it('ignore les frappes du clavier virtuel Android (Gboard)', () => {
    expect(isKeyboardNavigationEvent({ key: 'Unidentified', keyCode: 229 })).toBe(false)
    expect(isKeyboardNavigationEvent({ key: 'Enter', keyCode: 229 })).toBe(false)
    expect(isKeyboardNavigationEvent({ key: 'Enter', isComposing: true })).toBe(false)
  })
})

describe('getLastInputModality', () => {
  it('vaut « pointer » par défaut (comportement tactile historique)', () => {
    expect(getLastInputModality()).toBe('pointer')
  })
})
