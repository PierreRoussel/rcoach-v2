import { describe, expect, it } from 'vitest'

import { stripCatalogEquipment } from '@/lib/workout/exercise-catalog-name-strip'

describe('stripCatalogEquipment', () => {
  it.each([
    ['Dumbbell Squat', 'Squat', 'dumbbell'],
    ['Squat (Dumbbell)', 'Squat', 'dumbbell'],
    ['Squat (Barbell)', 'Squat', 'barbell'],
    ['Squat haltère', 'Squat', 'dumbbell'],
    ['Shoulder Press, Dumbbells (Dumbbell)', 'Shoulder Press', 'dumbbell'],
    ['Dumbbell Curl', 'Curl', 'dumbbell'],
    ['Bicep Curl (Dumbbell)', 'Bicep Curl', 'dumbbell'],
    ['EZ Bar Curl', 'Curl', 'ez_bar'],
    ['Smith Machine Squat', 'Squat', 'smith_machine'],
    ['Trap Bar Deadlift', 'Deadlift', 'trap_bar'],
    ['Tirage à la poulie', 'Tirage', 'cable'],
    ['Leg Press (Machine)', 'Leg Press', 'machine'],
  ])('%s → %s + %s', (raw, name, equipment) => {
    const result = stripCatalogEquipment(raw)
    expect(result.name).toBe(name)
    expect(result.equipment).toBe(equipment)
    expect(result.protected).toBe(false)
  })

  it('laisse intacts les noms sans jeton', () => {
    expect(stripCatalogEquipment('Bench Press')).toEqual({
      name: 'Bench Press',
      equipment: null,
      weighted: false,
      protected: false,
    })
  })

  it('protège les mouvements dont le jeton fait partie du nom', () => {
    const swing = stripCatalogEquipment('Kettlebell Swing')
    expect(swing.name).toBe('Kettlebell Swing')
    expect(swing.protected).toBe(true)
    expect(stripCatalogEquipment('Cable Crossover').name).toBe('Cable Crossover')
  })

  it('ne coupe pas un préfixe français (« Barre au front »)', () => {
    expect(stripCatalogEquipment('Barre au front').name).toBe('Barre au front')
  })

  it('signale le jeton weighted sans le retirer', () => {
    const result = stripCatalogEquipment('Weighted Pull Up')
    expect(result.weighted).toBe(true)
    expect(result.name).toBe('Weighted Pull Up')
  })

  it.each([
    ['Biceps Curls With Dumbbell', 'Biceps Curls', 'dumbbell'],
    ['Pull Ups on Machine', 'Pull Ups', 'machine'],
    ['Upright Row w/ Dumbbells (Dumbbell)', 'Upright Row', 'dumbbell'],
    ['Military Press mit SZ-Bar', 'Military Press', 'ez_bar'],
    ['Shoulder Press, on Machine', 'Shoulder Press', 'machine'],
    ['Incline Bench Press - Dumbbell', 'Incline Bench Press', 'dumbbell'],
    ['Single-Leg Lunge with Kettlebell:', 'Single-Leg Lunge', 'kettlebell'],
    ['Incline Dumbbell Press', 'Incline Press', 'dumbbell'],
    ['Triceps Extensions on Cable With Bar', 'Triceps Extensions With Bar', 'cable'],
    ['dumbbell snatch', 'snatch', 'dumbbell'],
    ['Curl biceps avec haltères', 'Curl biceps', 'dumbbell'],
    ['Curl biceps (Haltères)', 'Curl biceps', 'dumbbell'],
    ['Traction assistée (Bande)', 'Traction assistée', 'band'],
    ['Hip thrust à l\'haltère', 'Hip thrust', 'dumbbell'],
    ['Swings au kettlebell', 'Swings au kettlebell', 'kettlebell'],
    ['Rowing avec haltères buste penché', 'Rowing buste penché', 'dumbbell'],
    ['Écarté à la poulie pour le bas des pectoraux', 'Écarté pour le bas des pectoraux', 'cable'],
    ['Développé poitrine à la poulie, en décliné', 'Développé poitrine, en décliné', 'cable'],
    ['Curl biceps avec barre SZ', 'Curl biceps', 'ez_bar'],
  ])('liants et formes françaises : %s → %s', (raw, name, equipment) => {
    const result = stripCatalogEquipment(raw)
    expect(result.name).toBe(name)
    expect(result.equipment).toBe(equipment)
  })

  it.each([
    'Tirage à la poulie haute en alternance',
    'Relevés de jambes à la barre fixe',
    'Machine à curl biceps',
    'Foam Roll IT Band',
    'Calf Press Using Leg Press Machine',
    'Double Kettlebell Front Squat',
    'Squat avant avec deux kettlebells',
    'Band pull-apart with external rotation',
  ])('garde les jetons qui font partie du mouvement : %s', (raw) => {
    expect(stripCatalogEquipment(raw).name).toBe(raw)
  })

  it('garde le nom déjà nettoyé quand le jeton suivant est protégé', () => {
    const result = stripCatalogEquipment('Omni Cable Cross-over (Barbell)')
    expect(result.name).toBe('Omni Cable Cross-over')
    expect(result.protected).toBe(true)
  })
})
