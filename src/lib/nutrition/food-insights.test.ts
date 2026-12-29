import { describe, expect, it } from 'vitest'

import { getFoodInsights, type FoodInsightSource } from '@/lib/nutrition/food-insights'

/** kcal, protéines, glucides, lipides, sucres, gras saturés, sel : pour 100 g. */
function food(
  name: string,
  [calories, protein_g, carbs_g, fat_g, sugar_g, saturated_fat_g, salt_g]: (number | null)[],
  serving_label = '100 g',
): FoodInsightSource {
  return {
    name,
    calories: calories!,
    protein_g: protein_g!,
    carbs_g: carbs_g!,
    fat_g: fat_g!,
    sugar_g: sugar_g!,
    saturated_fat_g: saturated_fat_g!,
    salt_g: salt_g!,
    serving_label,
  }
}

const ids = (source: FoodInsightSource) => getFoodInsights(source).map((insight) => insight.id)

describe('getFoodInsights', () => {
  it.each([
    ['poulet', food('Poulet, filet, cuit', [147, 29, 0, 3, 0, 0.9, 0.2]), ['protein']],
    ['skyr', food('Skyr nature', [63, 10.5, 4, 0.2, 4, 0.1, 0.1]), ['protein']],
    ['riz cuit', food('Riz blanc, cuit', [145, 2.9, 31.7, 0.4, 0.1, 0.1, 0]), ['carbs']],
    ['amandes', food('Amande', [620, 21, 9, 52, 4.5, 4, 0]), ['good-fats']],
    ['courgette', food('Courgette, crue', [17, 1.2, 2, 0.3, 1.9, 0.1, 0]), ['low-calorie']],
    ['comté', food('Comté', [418, 27, 1, 34, 0, 21, 0.8]), ['protein', 'saturated-fat']],
    ['jambon cru', food('Jambon cru', [230, 27, 0.5, 13, 0.5, 4.8, 5]), ['protein', 'salt']],
    ['bonbons', food('Bonbons', [350, 5, 80, 0.2, 60, 0.1, 0.1]), ['sugar']],
  ])('%s', (_, source, expected) => {
    expect(ids(source)).toEqual(expected)
  })

  it('n’annonce pas de protéines pour un légume vert, malgré leur part de l’énergie', () => {
    expect(ids(food('Épinard, cru', [27, 2.9, 1.8, 0.5, 0.4, 0.1, 0.2]))).toEqual(['low-calorie'])
  })

  it('reconnaît une huile sans sel renseigné', () => {
    expect(ids(food('Huile d’olive', [824, 0, 0, 91.6, 0, 13.3, null]))).toEqual(['good-fats'])
  })

  it('n’annonce pas de bonnes graisses pour les frites ni la mayonnaise', () => {
    expect(ids(food('Frites', [290, 3.5, 36, 14, 0.5, 1.5, 0.1]))).not.toContain('good-fats')
    expect(ids(food('Mayonnaise', [700, 1.2, 2, 76, 1.5, 6, 1.2]))).not.toContain('good-fats')
  })

  it('ne met en avant ni charcuterie grasse et salée, ni sauce soja, ni bonbon aux polyols', () => {
    expect(ids(food('Merguez', [280, 16, 1, 23, 0.5, 9, 2]))).toEqual(['saturated-fat', 'salt'])
    expect(ids(food('Sauce soja', [77, 9, 8, 0.5, 2, 0.1, 14]))).toEqual(['salt'])
    expect(ids(food('Bonbon dur, sans sucres', [240, 0, 97, 0, 0, 0, 0]))).toEqual([])
  })

  it('applique aux boissons des seuils plus stricts', () => {
    expect(ids(food('Cola', [42, 0, 10.6, 0, 10.6, 0, 0]))).toEqual(['sugar'])
    expect(ids(food('Thé glacé', [28, 0, 6.8, 0, 6.8, 0, 0]))).toEqual(['sugar'])
    expect(ids(food('Ice tea maison', [28, 0, 6.8, 0, 6.8, 0, 0], '250 ml'))).toEqual(['sugar'])
    // Même sucre dans un fruit : rien à signaler.
    expect(ids(food('Fraise', [36, 0.8, 6.8, 0.3, 6.8, 0, 0]))).toEqual(['low-calorie'])
    // « Riz au lait » n'est pas une boisson.
    expect(ids(food('Riz au lait', [130, 3.5, 21, 3, 12, 2, 0.1]))).toEqual([])
  })

  it('ne conclut rien d’une valeur inconnue', () => {
    expect(ids(food('Pain', [265, 9, 52, 1.5, null, null, null]))).toEqual([])
    expect(ids(food('Huile', [900, 0, 0, 100, null, null, null]))).toEqual([])
  })

  it('ignore une fiche sans énergie ou aux macros impossibles', () => {
    expect(ids(food('Eau', [0, 0, 0, 0, 0, 0, 0]))).toEqual([])
    expect(ids(food('Erreur', [200, 90, 50, 0, 0, 0, 0]))).toEqual([])
  })

  it('se fie aux macros quand l’énergie est sous-déclarée', () => {
    expect(ids(food('Gâteau', [10, 5, 50, 20, 20, 5, 0.3]))).toEqual([])
  })
})
