import { describe, expect, it, beforeEach } from 'vitest'

import {
  isLineEquipmentSchemaError,
  resetLineEquipmentSchemaCache,
  stripLineEquipmentSelection,
  stripLineEquipmentVariables,
} from '@/lib/graphql/line-equipment-schema'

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

  it.each([
    ['equipment', 'tracking_mode'],
    ['tracking_mode', 'equipment'],
  ])('removes %s and %s whatever their order', (first, second) => {
    const query = `
      workout_exercises {
        id
        ${first}
        ${second}
        exercise {
          id
          equipment
          tracking_mode
        }
      }
    `

    expect(stripLineEquipmentSelection(query)).toBe(`
      workout_exercises {
        id
        exercise {
          id
          equipment
          tracking_mode
        }
      }
    `)
  })

  it('handles CRLF line endings', () => {
    const query = '  equipment\r\n  tracking_mode\r\n  exercise {\r\n    equipment\r\n  }'
    expect(stripLineEquipmentSelection(query)).toBe('  exercise {\r\n    equipment\r\n  }')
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
