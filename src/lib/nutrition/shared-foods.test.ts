import { describe, expect, it } from 'vitest'

import {
  describeExistingBarcodeFood,
  FOOD_IN_USE_BY_OTHERS_MESSAGE,
  isFoodInUseError,
  toFoodDeleteErrorMessage,
} from '@/lib/nutrition/shared-foods'

const fkError = new Error(
  'Foreign key violation. update or delete on table "foods" violates foreign key constraint "meal_log_entries_food_id_fkey" on table "meal_log_entries"',
)

describe('isFoodInUseError', () => {
  it('detects the meal_log_entries FK on food deletion', () => {
    expect(isFoodInUseError(fkError)).toBe(true)
  })

  it('ignores insert FK errors (food not synced yet)', () => {
    expect(
      isFoodInUseError(
        new Error('insert or update on table "meal_log_entries" violates foreign key constraint'),
      ),
    ).toBe(false)
  })
})

describe('toFoodDeleteErrorMessage', () => {
  it('maps the FK error to a French message', () => {
    expect(toFoodDeleteErrorMessage(fkError)).toBe(FOOD_IN_USE_BY_OTHERS_MESSAGE)
  })

  it('keeps other errors', () => {
    expect(toFoodDeleteErrorMessage(new Error('Not authenticated'))).toBe('Not authenticated')
  })
})

describe('describeExistingBarcodeFood', () => {
  it('names the existing food and brand', () => {
    expect(describeExistingBarcodeFood({ name: 'Skyr nature', brand: 'Siggi' })).toBe(
      'Cet aliment existe déjà (« Skyr nature · Siggi ») : il est sélectionné pour éviter un doublon.',
    )
  })
})
