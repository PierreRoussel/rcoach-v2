import type { FoodPortionType } from '@/hooks/useFoodRenameAndPortions'
import { formatNutrient, type PortionInput } from '@/lib/nutrition/nutrient-math'
import {
  findStandardPortions,
  hasGenericDefaultPortion,
  isStandardPortionId,
  STANDARD_PORTION_ID_PREFIX,
} from '@/lib/nutrition/standard-portions'
import type { Food } from '@/lib/nutrition/types'

type PortionFood = Pick<Food, 'serving_size_g' | 'serving_label'> & Partial<Pick<Food, 'name'>>

export type PortionOptionId = 'grams' | 'default' | string

export type PortionOption = {
  id: PortionOptionId
  label: string
  sizeG: number | null
  kind: 'grams' | 'portion'
}

/**
 * Libellé d'une option de portion : « pot (125 g) », « Grammes », et « 100 g » plutôt que
 * « 100 g (100 g) » quand le libellé porte déjà le poids.
 */
export function formatPortionOptionLabel(option: PortionOption): string {
  if (option.kind === 'grams') return option.label
  const grams = `${formatNutrient(option.sizeG ?? 0)} g`
  return option.label.trim() === grams ? grams : `${option.label} (${grams})`
}

/** Libellé du champ quantité : « Quantité (g) » ou « Nombre de portions · pot (125 g) ». */
export function portionQuantityLabel(option: PortionOption): string {
  if (option.kind === 'grams') return 'Quantité (g)'
  return `Nombre de portions · ${formatPortionOptionLabel(option)}`
}

function isWholeNumberRatio(value: number) {
  return value > 0 && Math.abs(value - Math.round(value)) < 0.001
}

function coercePortionQuantity(value: unknown, fallback: number) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

/**
 * Portions communautaires + portions usuelles (« œuf moyen », « pot »…) pour les aliments
 * sans portion propre. Une portion usuelle de même taille ou même nom qu'une portion
 * communautaire est ignorée.
 */
export function withStandardPortionTypes(
  food: PortionFood,
  portionTypes: FoodPortionType[],
): FoodPortionType[] {
  const standard = findStandardPortions(food)
  if (standard.length === 0) {
    return portionTypes
  }

  const takenSizes = new Set(portionTypes.map((type) => Number(type.portion_size_g)))
  const takenLabels = new Set(portionTypes.map((type) => type.portion_name.trim().toLowerCase()))

  return [
    ...portionTypes,
    ...standard
      .filter((item) => !takenSizes.has(item.sizeG) && !takenLabels.has(item.label.toLowerCase()))
      .map((item) => ({
        id: `${STANDARD_PORTION_ID_PREFIX}${item.slug}`,
        portion_name: item.label,
        portion_size_g: item.sizeG,
        created_at: '',
      })),
  ]
}

export function buildPortionOptions(
  food: PortionFood,
  communityPortionTypes: FoodPortionType[],
): PortionOption[] {
  const portionTypes = withStandardPortionTypes(food, communityPortionTypes)
  const options: PortionOption[] = [
    { id: 'grams', label: 'Grammes', sizeG: null, kind: 'grams' },
    {
      id: 'default',
      label: food.serving_label || `${food.serving_size_g} g`,
      sizeG: Number(food.serving_size_g),
      kind: 'portion',
    },
  ]

  for (const portionType of portionTypes) {
    options.push({
      id: portionType.id,
      label: portionType.portion_name,
      sizeG: Number(portionType.portion_size_g),
      kind: 'portion',
    })
  }

  return options
}

export function portionInputFromOption(
  option: PortionOption,
  quantity: number,
  food: Pick<Food, 'serving_size_g'>,
): PortionInput {
  if (option.kind === 'grams') {
    return { mode: 'grams', quantityG: quantity }
  }

  if (option.id === 'default') {
    return { mode: 'servings', servings: quantity }
  }

  return {
    mode: 'servings',
    servings: quantity,
    servingSizeG: option.sizeG ?? Number(food.serving_size_g),
  }
}

export function resolveDefaultPortionSelection(
  food: Pick<Food, 'serving_size_g'> & Partial<Pick<Food, 'serving_label'>>,
  portionOptions: PortionOption[],
): { optionId: PortionOptionId; quantity: number } {
  const defaultOption = portionOptions.find((option) => option.id === 'default')

  // « 1 × 100 g » ne veut rien dire pour un œuf : on propose « 1 œuf moyen ».
  const standardOption = portionOptions.find((option) => isStandardPortionId(option.id))
  if (
    standardOption &&
    hasGenericDefaultPortion({
      serving_size_g: food.serving_size_g,
      serving_label: food.serving_label ?? defaultOption?.label ?? '100 g',
    })
  ) {
    return { optionId: standardOption.id, quantity: 1 }
  }

  if (defaultOption?.kind === 'portion') {
    return { optionId: 'default', quantity: 1 }
  }

  const firstOption = portionOptions[0]
  if (firstOption?.kind === 'grams') {
    return { optionId: 'grams', quantity: Number(food.serving_size_g) || 100 }
  }

  return { optionId: firstOption?.id ?? 'grams', quantity: 1 }
}

export function resolveInitialPortionOption(
  portion: PortionInput,
  food: Pick<Food, 'serving_size_g'> & Partial<Pick<Food, 'serving_label' | 'name'>>,
  communityPortionTypes: FoodPortionType[],
): { optionId: PortionOptionId; quantity: number } {
  const portionTypes = food.name
    ? withStandardPortionTypes(
        { ...food, serving_label: food.serving_label ?? '100 g' },
        communityPortionTypes,
      )
    : communityPortionTypes
  const defaultGramsFallback = Number(food.serving_size_g) || 100

  if (portion.mode === 'grams') {
    const quantityG = coercePortionQuantity(portion.quantityG, defaultGramsFallback)

    for (const portionType of portionTypes) {
      const sizeG = Number(portionType.portion_size_g)
      if (sizeG > 0) {
        const count = quantityG / sizeG
        if (isWholeNumberRatio(count)) {
          return { optionId: portionType.id, quantity: Math.round(count) }
        }
      }
    }

    const defaultSizeG = Number(food.serving_size_g)
    if (defaultSizeG > 0) {
      const count = quantityG / defaultSizeG
      if (isWholeNumberRatio(count)) {
        return { optionId: 'default', quantity: Math.round(count) }
      }
    }

    return { optionId: 'grams', quantity: quantityG }
  }

  if (portion.servingSizeG != null) {
    const defaultSizeG = Number(food.serving_size_g)
    if (portion.servingSizeG !== defaultSizeG) {
      const match = portionTypes.find(
        (portionType) => Number(portionType.portion_size_g) === portion.servingSizeG,
      )
      if (match) {
        return {
          optionId: match.id,
          quantity: coercePortionQuantity(portion.servings, 1),
        }
      }
    }
  }

  return { optionId: 'default', quantity: coercePortionQuantity(portion.servings, 1) }
}

export function portionToStoredFields(
  food: Pick<Food, 'serving_size_g'>,
  portion: PortionInput,
): { quantity_g: number | null; servings: number | null } {
  if (portion.mode === 'grams') {
    return { quantity_g: portion.quantityG, servings: null }
  }

  const servingSizeG = portion.servingSizeG ?? Number(food.serving_size_g)
  const defaultServingSizeG = Number(food.serving_size_g)

  if (portion.servingSizeG != null && servingSizeG !== defaultServingSizeG) {
    return { quantity_g: portion.servings * servingSizeG, servings: null }
  }

  return { quantity_g: null, servings: portion.servings }
}

export type QuickAddPortion = {
  portion: PortionInput
  /** Nom de la portion usuelle utilisée (« œuf moyen »), sinon null. */
  standardLabel: string | null
}

/**
 * Ajout rapide (bouton + de la liste) : portion fréquente de l'utilisateur si connue,
 * sinon 1 portion usuelle (« 1 œuf moyen » = 50 g) pour un aliment générique,
 * sinon 1 × la portion par défaut. Même résultat que le choix par défaut du sélecteur.
 */
export function resolveQuickAddPortion(
  food: PortionFood | null | undefined,
  quickAddPortion?: PortionInput,
): QuickAddPortion {
  if (quickAddPortion) {
    return { portion: quickAddPortion, standardLabel: null }
  }

  const [standard] = food ? findStandardPortions(food) : []
  if (standard) {
    return {
      portion: { mode: 'servings', servings: 1, servingSizeG: standard.sizeG },
      standardLabel: standard.label,
    }
  }

  return { portion: { mode: 'servings', servings: 1 }, standardLabel: null }
}
