import { describe, expect, it, beforeEach } from 'vitest'

import {
  isLineEquipmentSchemaError,
  resetLineEquipmentSchemaCache,
  stripLineEquipmentSelection,
  stripLineEquipmentVariables,
} from '@/lib/graphql/line-equipment-request'

describe('stripLineEquipmentSelection', () => {
  it('removes line equipment above nested exercise blocks', () => {
    const query = `
      workout_template_exercises {
        id
        equipment
        exercise {
          id
          equipment
        }
      }
    `

    expect(stripLineEquipmentSelection(query)).toBe(`
      workout_template_exercises {
        id
        exercise {
          id
          equipment
        }
      }
    `)
  })

  it('keeps catalog equipment_options and exercise.equipment', () => {
    const query = `
      exercises {
        equipment
        equipment_options
      }
    `

    expect(stripLineEquipmentSelection(query)).toBe(query)
  })
})

describe('stripLineEquipmentVariables', () => {
  it('removes nested equipment keys from insert payloads', () => {
    expect(
      stripLineEquipmentVariables({
        object: {
          title: 'Séance',
          workout_exercises: {
            data: [{ exercise_id: '1', equipment: 'barbell', sort_order: 0 }],
          },
        },
      }),
    ).toEqual({
      object: {
        title: 'Séance',
        workout_exercises: {
          data: [{ exercise_id: '1', sort_order: 0 }],
        },
      },
    })
  })
})

describe('isLineEquipmentSchemaError', () => {
  beforeEach(() => {
    resetLineEquipmentSchemaCache()
  })

  it('matches Hasura missing-field errors on line tables', () => {
    expect(
      isLineEquipmentSchemaError(
        new Error(
          "field 'equipment' not found in type: 'workout_template_exercises'",
        ),
      ),
    ).toBe(true)
  })

  it('ignores catalog exercise equipment errors', () => {
    expect(
      isLineEquipmentSchemaError(
        new Error("field 'equipment' not found in type: 'exercises'"),
      ),
    ).toBe(false)
  })
})

