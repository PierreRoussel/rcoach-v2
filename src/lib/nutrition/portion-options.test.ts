import { describe, expect, it } from 'vitest'

import {
  buildPortionOptions,
  formatPortionOptionLabel,
  portionQuantityLabel,
  portionInputFromOption,
  portionToStoredFields,
  resolveDefaultPortionSelection,
  resolveInitialPortionOption,
} from '@/lib/nutrition/portion-options'

const food = {
  serving_size_g: 100,
  serving_label: 'pot',
}

const portionTypes = [
  {
    id: 'slice-1',
    portion_name: 'tranche',
    portion_size_g: 30,
    created_at: '',
  },
]

describe('buildPortionOptions', () => {
  it('includes grams, default portion, and custom portion types', () => {
    expect(buildPortionOptions(food, portionTypes)).toEqual([
      { id: 'grams', label: 'Grammes', sizeG: null, kind: 'grams' },
      { id: 'default', label: 'pot', sizeG: 100, kind: 'portion' },
      { id: 'slice-1', label: 'tranche', sizeG: 30, kind: 'portion' },
    ])
  })
})

describe('portionInputFromOption', () => {
  it('maps grams and default portion options', () => {
    const options = buildPortionOptions(food, portionTypes)

    expect(portionInputFromOption(options[0]!, 120, food)).toEqual({
      mode: 'grams',
      quantityG: 120,
    })
    expect(portionInputFromOption(options[1]!, 2, food)).toEqual({
      mode: 'servings',
      servings: 2,
    })
  })

  it('maps custom portion types with servingSizeG', () => {
    const options = buildPortionOptions(food, portionTypes)

    expect(portionInputFromOption(options[2]!, 3, food)).toEqual({
      mode: 'servings',
      servings: 3,
      servingSizeG: 30,
    })
  })
})

describe('resolveDefaultPortionSelection', () => {
  it('defaults to one serving of the food portion', () => {
    const options = buildPortionOptions(food, portionTypes)

    expect(resolveDefaultPortionSelection(food, options)).toEqual({
      optionId: 'default',
      quantity: 1,
    })
  })
})

describe('resolveInitialPortionOption', () => {
  it('resolves servings and custom serving sizes', () => {
    expect(resolveInitialPortionOption({ mode: 'servings', servings: 2 }, food, portionTypes)).toEqual({
      optionId: 'default',
      quantity: 2,
    })
    expect(
      resolveInitialPortionOption(
        { mode: 'servings', servings: 3, servingSizeG: 30 },
        food,
        portionTypes,
      ),
    ).toEqual({
      optionId: 'slice-1',
      quantity: 3,
    })
  })

  it('infers portion types from stored grams when possible', () => {
    expect(resolveInitialPortionOption({ mode: 'grams', quantityG: 90 }, food, portionTypes)).toEqual({
      optionId: 'slice-1',
      quantity: 3,
    })
    expect(resolveInitialPortionOption({ mode: 'grams', quantityG: 155 }, food, portionTypes)).toEqual({
      optionId: 'grams',
      quantity: 155,
    })
  })

  it('falls back to safe quantities when portion values are missing', () => {
    expect(
      resolveInitialPortionOption({ mode: 'servings', servings: undefined as never }, food, portionTypes),
    ).toEqual({
      optionId: 'default',
      quantity: 1,
    })
    expect(
      resolveInitialPortionOption({ mode: 'grams', quantityG: undefined as never }, food, portionTypes),
    ).toEqual({
      optionId: 'default',
      quantity: 1,
    })
  })
})

describe('portionToStoredFields', () => {
  it('stores default servings as servings', () => {
    expect(portionToStoredFields(food, { mode: 'servings', servings: 2 })).toEqual({
      quantity_g: null,
      servings: 2,
    })
  })

  it('stores custom portion servings as quantity_g', () => {
    expect(
      portionToStoredFields(food, { mode: 'servings', servings: 2, servingSizeG: 30 }),
    ).toEqual({
      quantity_g: 60,
      servings: null,
    })
  })

  it('stores grams directly', () => {
    expect(portionToStoredFields(food, { mode: 'grams', quantityG: 75 })).toEqual({
      quantity_g: 75,
      servings: null,
    })
  })
})

describe('libellés des options de portion', () => {
  const grams = { id: 'grams', label: 'Grammes', sizeG: null, kind: 'grams' } as const
  const pot = { id: 'default', label: 'pot', sizeG: 125, kind: 'portion' } as const
  const hundred = { id: 'default', label: '100 g', sizeG: 100, kind: 'portion' } as const

  it('ne répète pas le poids quand le libellé est déjà « 100 g »', () => {
    expect(formatPortionOptionLabel(hundred)).toBe('100 g')
    expect(formatPortionOptionLabel(pot)).toBe('pot (125 g)')
    expect(formatPortionOptionLabel(grams)).toBe('Grammes')
  })

  it('libellé du champ quantité : grammes ou nombre de portions', () => {
    expect(portionQuantityLabel(grams)).toBe('Quantité (g)')
    expect(portionQuantityLabel(pot)).toBe('Nombre de portions · pot (125 g)')
    expect(portionQuantityLabel(hundred)).toBe('Nombre de portions · 100 g')
  })
})
