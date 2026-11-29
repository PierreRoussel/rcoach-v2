import { describe, expect, it } from 'vitest'

import {
  allInstanceEquipmentOptions,
  catalogEquipmentOptionsForLine,
  defaultLineEquipment,
  exerciseInstanceKey,
} from '@/lib/workout/exercise-instance-key'
import { EQUIPMENT } from '@/lib/workout/exercise-meta'

describe('exerciseInstanceKey', () => {
  it('sépare barre et haltères pour le même exercise_id', () => {
    const id = 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'
    expect(exerciseInstanceKey(id, 'barbell')).not.toBe(
      exerciseInstanceKey(id, 'dumbbell'),
    )
  })
})

describe('defaultLineEquipment', () => {
  it('préfère le défaut catalogue quand présent dans options', () => {
    const equipment = defaultLineEquipment({
      equipment: 'barbell',
      equipment_options: ['barbell', 'dumbbell'],
    })
    expect(equipment).toBe('barbell')
  })
})

describe('allInstanceEquipmentOptions', () => {
  it('expose toute la liste EQUIPMENT avec préférés en tête', () => {
    expect(allInstanceEquipmentOptions(['dumbbell', 'barbell'])).toEqual([
      'dumbbell',
      'barbell',
      ...EQUIPMENT.filter((item) => item !== 'dumbbell' && item !== 'barbell'),
    ])
  })
})

describe('catalogEquipmentOptionsForLine', () => {
  it('propose tous les équipements même si le catalogue n’en a qu’un', () => {
    const exercise = {
      id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
      name: 'Curl',
      equipment: 'dumbbell',
      equipment_options: ['dumbbell'],
      muscle_group: 'biceps',
      is_public: true,
    }

    const options = catalogEquipmentOptionsForLine(
      exercise.id,
      [exercise as never],
      'dumbbell',
    )
    expect(options[0]).toBe('dumbbell')
    expect(options).toHaveLength(EQUIPMENT.length)
    expect(new Set(options).size).toBe(EQUIPMENT.length)
  })
})
