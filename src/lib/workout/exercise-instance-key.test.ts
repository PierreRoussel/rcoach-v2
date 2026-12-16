import { describe, expect, it } from 'vitest'

import {
  allInstanceEquipmentOptions,
  catalogEquipmentOptionsForLine,
  defaultLineEquipment,
  exerciseInstanceKey,
} from '@/lib/workout/exercise-instance-key'
import { EQUIPMENT, EQUIPMENT_V2 } from '@/lib/workout/exercise-meta'

const EQUIPMENT_V1 = EQUIPMENT.filter(
  (item) => !(EQUIPMENT_V2 as readonly string[]).includes(item),
)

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
      ...EQUIPMENT_V1.filter((item) => item !== 'dumbbell' && item !== 'barbell'),
    ])
  })

  it('n’ajoute les équipements v2 que s’ils sont dans les options', () => {
    expect(allInstanceEquipmentOptions(['barbell'])).not.toContain('ez_bar')
    expect(allInstanceEquipmentOptions(['ez_bar', 'barbell']).slice(0, 2)).toEqual([
      'ez_bar',
      'barbell',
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
    expect(options).toHaveLength(EQUIPMENT_V1.length)
    expect(new Set(options).size).toBe(EQUIPMENT_V1.length)
  })
})
