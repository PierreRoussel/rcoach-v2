import { describe, expect, it } from 'vitest'

import {
  MOVEMENTS,
  renderMovement,
  type HeldGear,
  type Movement,
  type MovementId,
} from './movements'
import { renderFigureExercise, scalePathY, type FigureExercise } from './rig'

const viewBoxOf = (svg: string) => /viewBox="([^"]+)"/.exec(svg)?.[1]
const idsOf = (svg: string) => [...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1])

const GEARS: HeldGear[] = ['none', 'dumbbell', 'barbell', 'kettlebell', 'cable']
/** Tous les mouvements, avec chaque charge possible. */
const FIGURE_EXERCISES = (Object.keys(MOVEMENTS) as MovementId[]).flatMap((id) =>
  GEARS.map((gear): { id: string; movement: Movement } => ({
    id: `${id}-${gear}`,
    movement: MOVEMENTS[id](gear),
  })),
)

describe('renderFigureExercise', () => {
  it.each(FIGURE_EXERCISES.map((e) => [e.id, e] as const))(
    '%s : SVG valides et thémables',
    (_, exercise) => {
      const steps = renderMovement(exercise.id, exercise.movement)
      expect(steps.map((s) => s.label)).toEqual(exercise.movement.steps.map((s) => s.label))
      for (const step of steps) {
        expect(step.svg.startsWith('<svg')).toBe(true)
        expect(step.svg).not.toMatch(/NaN|undefined|Infinity/)
        expect(step.svg).toContain('var(--ex-muscle')
        // Aucune couleur figée hors des valeurs de repli des variables CSS.
        expect(step.svg.replace(/var\(--ex-[a-z-]+, #[0-9a-f]{6}\)/g, '')).not.toMatch(
          /#[0-9a-f]{3,6}\b|rgb\(/,
        )
      }
    },
  )

  it('cadre commun aux étapes : la figure ne saute pas', () => {
    for (const exercise of FIGURE_EXERCISES) {
      const boxes = renderMovement(exercise.id, exercise.movement).map((s) => viewBoxOf(s.svg))
      expect(new Set(boxes).size).toBe(1)
      const [, , width, height] = boxes[0]!.split(' ').map(Number)
      expect(width).toBeGreaterThan(100)
      expect(height).toBeGreaterThan(100)
    }
  })

  it('ids SVG uniques entre étapes et exercices (SVG injectés inline)', () => {
    const ids = FIGURE_EXERCISES.flatMap((e) =>
      renderMovement(e.id, e.movement).flatMap((s) => idsOf(s.svg)),
    )
    expect(new Set(ids).size).toBe(ids.length)
    expect(new Set(FIGURE_EXERCISES.map((e) => e.id)).size).toBe(FIGURE_EXERCISES.length)
  })

  it('colore uniquement les muscles demandés', () => {
    const base: FigureExercise = {
      id: 'test',
      muscles: [],
      steps: [
        { label: 'Debout', pose: { leg: { thigh: 0, shank: 0 }, arm: { upper: 0, fore: 0 } } },
      ],
    }
    const count = (e: FigureExercise) =>
      renderFigureExercise(e)[0].svg.split('--ex-muscle').length - 1
    expect(count(base)).toBe(0)
    // Biceps : un par bras ; fessiers : une zone sur le bassin.
    expect(count({ ...base, muscles: ['biceps'] })).toBe(2)
    expect(count({ ...base, muscles: ['biceps', 'glutes'] })).toBe(3)
  })

  it('dessine uniquement le matériel demandé', () => {
    const firstStep = (id: MovementId, gear: HeldGear = 'none') =>
      renderMovement(id, MOVEMENTS[id](gear))[0].svg
    // Disque de la barre, vu de face.
    expect(firstStep('benchPress', 'barbell')).toContain('<circle r="60"')
    expect(firstStep('curl', 'dumbbell')).not.toContain('<circle')
    expect(firstStep('pushUp')).not.toContain('<rect')
  })
})

describe('scalePathY', () => {
  it('écrase les ordonnées, arcs compris', () => {
    expect(scalePathY('M 1 10 L 2 20 A 5 6 0 0 1 3 30 C 1 2 3 4 5 6 Z', 0.5)).toBe(
      'M 1 5 L 2 10 A 5 3 0 0 1 3 15 C 1 1 3 2 5 3 Z',
    )
    expect(scalePathY('M 1 10', 1)).toBe('M 1 10')
  })
})
