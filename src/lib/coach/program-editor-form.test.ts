import { describe, expect, it } from 'vitest'

import {
  buildProgramDuplicateInput,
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

describe('buildProgramDuplicateInput', () => {
  it('copie les séances figées dans un brouillon sans client qui démarre aujourd’hui', () => {
    const snapshot = { name: 'Haut du corps', exercises: [] }
    const input = buildProgramDuplicateInput(
      {
        name: ' Force 12 semaines ',
        duration_weeks: 12,
        program_sessions: [
          {
            week_index: 2,
            day_of_week: 3,
            workout_template_id: 't1',
            sort_order: 1,
            template_snapshot: snapshot,
            time_local: '07:30:00',
          },
          {
            week_index: 0,
            day_of_week: 0,
            workout_template_id: 't2',
            sort_order: null,
            template_snapshot: snapshot,
          },
        ],
      },
      '2026-12-18',
    )

    expect(input).toMatchObject({
      name: 'Force 12 semaines (copie)',
      athleteId: null,
      durationWeeks: 12,
      startDate: '2026-12-18',
      status: 'draft',
    })
    expect(input.sessions).toEqual([
      {
        weekIndex: 2,
        dayOfWeek: 3,
        workoutTemplateId: 't1',
        sortOrder: 1,
        templateSnapshot: snapshot,
        timeLocal: '07:30:00',
      },
      {
        weekIndex: 0,
        dayOfWeek: 0,
        workoutTemplateId: 't2',
        sortOrder: 0,
        templateSnapshot: snapshot,
        timeLocal: null,
      },
    ])
  })

  it('garde une durée d’une semaine et aucune séance pour un ancien programme vide', () => {
    const input = buildProgramDuplicateInput({ name: 'Ancien', duration_weeks: null }, '2026-12-18')
    expect(input.durationWeeks).toBe(1)
    expect(input.sessions).toEqual([])
  })
})
