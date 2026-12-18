import { describe, expect, it } from 'vitest'

import {
  changedProgramHeaderFields,
  programHeaderLeaveDescription,
  programNameError,
} from './program-editor-form'

describe('programNameError', () => {
  it('exige un nom non vide (espaces ignorés)', () => {
    expect(programNameError('')).toBe('Donnez un nom au programme.')
    expect(programNameError('   ')).toBe('Donnez un nom au programme.')
    expect(programNameError('Force 12 semaines')).toBeNull()
  })
})

describe('changedProgramHeaderFields', () => {
  const saved = { name: 'Force', athleteId: 'a1', durationWeeks: 12, startDate: '2026-12-14' }

  it('ne voit aucun changement sur les valeurs enregistrées (espaces du nom ignorés)', () => {
    expect(changedProgramHeaderFields(saved, { ...saved, name: ' Force ' })).toEqual([])
  })

  it('liste les champs modifiés dans l’ordre de l’écran', () => {
    expect(
      changedProgramHeaderFields(saved, {
        ...saved,
        startDate: '2026-12-21',
        name: 'Force 2',
        durationWeeks: 4,
      }),
    ).toEqual(['name', 'durationWeeks', 'startDate'])
    expect(changedProgramHeaderFields(saved, { ...saved, athleteId: '' })).toEqual(['athleteId'])
  })
})

describe('programHeaderLeaveDescription', () => {
  it('nomme les champs perdus', () => {
    expect(programHeaderLeaveDescription(['name'])).toBe(
      'Vos changements (nom) ne sont pas enregistrés et seront perdus.',
    )
    expect(programHeaderLeaveDescription(['name', 'athleteId', 'startDate'])).toBe(
      'Vos changements (nom, client et date de début) ne sont pas enregistrés et seront perdus.',
    )
  })
})
