import { describe, expect, it } from 'vitest'

import { renderFrontExercise, type FrontExercise } from './front'

const base: FrontExercise = {
  id: 'test',
  muscles: [],
  steps: [{ label: 'Debout', pose: { leg: { thigh: 3 }, arm: { upper: 8 } } }],
}
const svgOf = (e: FrontExercise) => renderFrontExercise(e)[0].svg
const count = (e: FrontExercise) => svgOf(e).split('--ex-muscle').length - 1

describe('renderFrontExercise', () => {
  it('figure symétrique : cadre centré sur l’axe du corps', () => {
    const [x, , width] = /viewBox="([^"]+)"/.exec(svgOf(base))![1].split(' ').map(Number)
    expect(Math.abs(x + width / 2)).toBeLessThanOrEqual(1)
  })

  it('colore les muscles des deux côtés', () => {
    expect(count(base)).toBe(0)
    expect(count({ ...base, muscles: ['deltoids'] })).toBe(2)
    expect(count({ ...base, muscles: ['pecs'] })).toBe(2)
    // Tenseur du fascia lata sur chaque cuisse, moyen fessier de chaque côté du bassin.
    expect(count({ ...base, muscles: ['abductors'] })).toBe(4)
  })

  it('dessine uniquement le matériel demandé', () => {
    // Seuls cercles sans matériel : les yeux.
    expect(svgOf(base).split('<circle').length - 1).toBe(2)
    // Coussins de machine : seuls rectangles arrondis à 9.
    expect(svgOf(base)).not.toContain('rx="9"')
    expect(svgOf({ ...base, gear: { dumbbell: 'end' } })).toContain('<circle r="34"')
    expect(svgOf({ ...base, gear: { seat: true } })).toContain('rx="9"')
  })

  it('reprend la silhouette de l’app, découpée en segments articulés', () => {
    const svg = svgOf(base)
    // Tronc, tête, deux jambes et deux bras de trois segments chacun.
    expect(svg.split('<path id="ex-test-1-').length - 1).toBe(15)
    // Reliefs au trait même sans muscle ciblé (pectoraux, abdominaux, deltoïdes).
    expect(svg.split('fill:none;stroke').length - 1).toBeGreaterThanOrEqual(10)
    expect(svg).toContain('--ex-body')
    expect(svg).toContain('--ex-line')
  })

  it('le côté gauche suit le droit sauf pose dédiée', () => {
    const lifted: FrontExercise = {
      ...base,
      steps: [
        { label: 'Écart', pose: { leg: { thigh: 38 }, leftLeg: { thigh: 3 }, arm: { upper: 8 } } },
      ],
    }
    const widthOf = (e: FrontExercise) =>
      Number(/viewBox="([^"]+)"/.exec(svgOf(e))![1].split(' ')[2])
    // Seule la jambe droite s'écarte : le cadre s'élargit, mais moins que si les deux s'écartaient.
    const both: FrontExercise = {
      ...base,
      steps: [{ label: 'Écart', pose: { leg: { thigh: 38 }, arm: { upper: 8 } } }],
    }
    expect(widthOf(lifted)).toBeGreaterThan(widthOf(base) + 100)
    expect(widthOf(both)).toBeGreaterThan(widthOf(lifted) + 100)
  })
})
