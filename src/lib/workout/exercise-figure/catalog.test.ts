import { describe, expect, it } from 'vitest'

import { heldGearOf, normalizeCatalogName, resolveCatalogMovement } from './catalog'
import { MOVEMENTS } from './movements'

const idOf = (name: string, equipment?: string) => resolveCatalogMovement(name, equipment)?.id

describe('resolveCatalogMovement', () => {
  it.each([
    ['Bench Press', 'barbell', 'benchPress'],
    ['Incline Bench Press', 'barbell', 'inclinePress'],
    ['Bicep Curl', 'dumbbell', 'curl'],
    ['Romanian Deadlift', 'barbell', 'romanianDeadlift'],
    ['Deadlift', 'barbell', 'deadlift'],
    ['Lat Pulldown', 'cable', 'latPulldown'],
    ['Pull Up', 'bodyweight', 'pullUp'],
    ['Push Up', 'bodyweight', 'pushUp'],
    ['Decline Push Up', 'bodyweight', 'declinePushUp'],
    ['Bulgarian Split Squat', 'dumbbell', 'bulgarianSplitSquat'],
    ['Unilateral Lunges', 'bodyweight', 'lunge'],
    ['Mountain climbers', 'bodyweight', 'mountainClimber'],
    ['Leg Curls (laying)', 'machine', 'lyingLegCurl'],
    ['Plank', 'bodyweight', 'plank'],
    ['Kettlebell Swing', 'kettlebell', 'kettlebellSwing'],
    // Plan frontal : figure vue de face.
    ['Lateral Raise', 'dumbbell', 'lateralRaise'],
    ['Chest Fly', 'dumbbell', 'lyingFly'],
    ['Cable Cross-over', 'cable', 'cableFly'],
    ['Pec Deck', 'machine', 'pecDeck'],
    ['Hip Abduction', 'machine', 'seatedAbduction'],
    ['Abduction while standing', 'bodyweight', 'standingAbduction'],
    ['Side Plank', 'bodyweight', 'sidePlank'],
    ['Cossack squat', 'other', 'lateralLunge'],
    // Échauffement, cardio et mobilité.
    ['Warm Up', 'bodyweight', 'highKnees'],
    ['Indoor Rower', 'machine', 'rowErg'],
    ['Stationary Bike', 'other', 'bike'],
    ['Cat-Cow', 'other', 'catCow'],
    ["Child's pose", 'bodyweight', 'childPose'],
    ['Hip Flexor Stretch', 'other', 'hipFlexorStretch'],
    ['Deadbug lesté', 'dumbbell', 'deadBug'],
    ['Handstand Pushup', 'bodyweight', 'handstandPushUp'],
    ['Inverted Rows', 'bodyweight', 'invertedRow'],
    ['Incline Chest-Supported Row', 'dumbbell', 'chestSupportedRow'],
    ['Rowing buste appuyé sur banc incliné', 'dumbbell', 'chestSupportedRow'],
  ])('%s (%s) → %s', (name, equipment, id) => {
    expect(idOf(name, equipment)).toBe(id)
  })

  it('même mouvement avant et après le retrait du matériel dans le nom', () => {
    for (const [before, after, equipment] of [
      ['Bench Press (Barbell)', 'Bench Press', 'barbell'],
      ['Bicep Curl (Dumbbell)', 'Bicep Curl', 'dumbbell'],
      ['Squat (Barbell)', 'Squat', 'barbell'],
      ['Alternating High Cable Row', 'Alternating High Row', 'cable'],
      ['Reverse Cable Flye', 'Reverse Flye', 'cable'],
      ['Incline Dumbbell Row', 'Incline Row', 'dumbbell'],
    ]) {
      expect(resolveCatalogMovement(before, equipment)).toEqual(
        resolveCatalogMovement(after, equipment),
      )
    }
  })

  it('aucune illustration plutôt qu’une illustration fausse', () => {
    for (const name of [
      'Bent over Flye', // buste penché : illisible de face comme de profil
      'Clamshell',
      'Front Wood Chop',
      'Foam Roller quadriceps',
      'Handstand',
      'Side stretch',
      'Rear-foot-elevated Hip Flexor Stretch',
      'Chest-Supported Rear Delt Raise',
      'Exercice inconnu',
    ]) {
      expect(idOf(name)).toBeUndefined()
    }
  })

  it('la prise serrée met les triceps en avant', () => {
    expect(resolveCatalogMovement('Close Grip Bench Press', 'barbell')?.muscles).toEqual([
      'triceps',
    ])
    expect(resolveCatalogMovement('Bench Press', 'barbell')?.muscles).toBeUndefined()
  })
})

describe('heldGearOf', () => {
  it('le nom prime sur l’équipement de la fiche', () => {
    expect(heldGearOf('squat (dumbbell)', 'barbell')).toBe('dumbbell')
    expect(heldGearOf('squat', 'barbell')).toBe('barbell')
    expect(heldGearOf('curl', 'band')).toBe('cable')
    expect(heldGearOf('squat', 'bodyweight')).toBe('none')
    expect(heldGearOf('squat')).toBe('none')
  })
})

describe('normalizeCatalogName', () => {
  it('minuscules, sans accents ni espaces superflus', () => {
    expect(normalizeCatalogName('  Jalón  al Pecho ')).toBe('jalon al pecho')
  })
})

it('illustre un box squat au poids du corps sans barre', () => {
  expect(MOVEMENTS.boxSquat('none').gear).not.toHaveProperty('barbell')
  expect(MOVEMENTS.boxSquat('barbell').gear).toHaveProperty('barbell', true)
})
