import { describe, expect, it } from 'vitest'

import { GET_WORKOUT_TEMPLATE } from '@/lib/graphql/operations'
import {
  isPrescriptionFieldsSchemaError,
  stripPrescriptionFieldsSelection,
} from '@/lib/graphql/prescription-fields-schema'

describe('prescription fields fallback', () => {
  it('détecte une colonne manquante', () => {
    expect(
      isPrescriptionFieldsSchemaError(new Error("field 'reps_max' not found in type: 'workout_template_sets'")),
    ).toBe(true)
    expect(isPrescriptionFieldsSchemaError(new Error('other'))).toBe(false)
  })

  it('retire les nouveaux champs sans toucher aux autres', () => {
    const stripped = stripPrescriptionFieldsSelection(GET_WORKOUT_TEMPLATE)
    for (const field of ['reps_max', 'tempo', 'target_percent_1rm', 'is_amrap', 'distance_m']) {
      expect(stripped).not.toMatch(new RegExp(`^\\s*${field}$`, 'm'))
    }
    expect(stripped).not.toMatch(/^\s*notes$/m)
    expect(stripped).toMatch(/^\s*target_rpe$/m)
    expect(stripPrescriptionFieldsSelection('workouts {\n  notes\n  title\n}')).toContain('notes')
  })
})
