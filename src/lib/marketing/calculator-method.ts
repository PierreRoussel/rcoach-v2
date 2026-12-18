import {
  ACTIVITY_LEVEL_DESCRIPTIONS_FR,
  ACTIVITY_LEVEL_LABELS_FR,
  ACTIVITY_LEVELS,
  SEX_LABELS_FR,
  computeBmrRounded,
  computeMaintenanceTdee,
  type AnthropometricValues,
} from '@/lib/marketing/calculators'
import {
  calculateBmi,
  calculateBodyFatPercentDeurenberg,
  formatBodyFatPercent,
} from '@/lib/nutrition/body-fat'
import { ACTIVITY_MULTIPLIERS, calculateBmr } from '@/lib/nutrition/tdee'
import type { ActivityLevel } from '@/lib/nutrition/types'

export type CalculatorMethodToolId = 'bmr' | 'dej' | 'img'

export type CalculatorExampleInput = AnthropometricValues & { activityLevel?: ActivityLevel }

export type CalculatorExample = {
  /** Profil de l’exemple, en une phrase. */
  profile: string
  /** Étapes du calcul, dans l’ordre, avec les valeurs intermédiaires. */
  steps: string[]
  /** Résultat tel qu’affiché par le calculateur. */
  result: string
}

const DECIMAL_FR = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 })
const MULTIPLIER_FR = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 })
const INTEGER_FR = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 })

function dec(value: number) {
  return DECIMAL_FR.format(value)
}

function int(value: number) {
  return INTEGER_FR.format(value)
}

export type ActivityMultiplierRow = {
  level: ActivityLevel
  label: string
  description: string
  multiplier: string
}

/** Lignes du tableau des coefficients, lues dans la même constante que le calcul. */
export function activityMultiplierRows(): ActivityMultiplierRow[] {
  return ACTIVITY_LEVELS.map((level) => ({
    level,
    label: ACTIVITY_LEVEL_LABELS_FR[level],
    description: ACTIVITY_LEVEL_DESCRIPTIONS_FR[level],
    multiplier: MULTIPLIER_FR.format(ACTIVITY_MULTIPLIERS[level]),
  }))
}

function describeProfile(input: CalculatorExampleInput) {
  const base = `${SEX_LABELS_FR[input.sex]}, ${input.age} ans, ${int(input.heightCm)} cm, ${dec(input.weightKg)} kg`
  return input.activityLevel
    ? `${base}, niveau d’activité « ${ACTIVITY_LEVEL_LABELS_FR[input.activityLevel]} »`
    : base
}

function bmrSteps(input: AnthropometricValues) {
  const constant = input.sex === 'male' ? '+ 5' : '− 161'
  const raw = calculateBmr(input)
  return {
    raw,
    steps: [
      `10 × ${dec(input.weightKg)} = ${dec(10 * input.weightKg)}`,
      `6,25 × ${int(input.heightCm)} = ${dec(6.25 * input.heightCm)}`,
      `5 × ${input.age} = ${dec(5 * input.age)}`,
      `${dec(10 * input.weightKg)} + ${dec(6.25 * input.heightCm)} − ${dec(5 * input.age)} ${constant} = ${dec(raw)} kcal`,
    ],
  }
}

/**
 * Exemple chiffré d’un calculateur, calculé avec les mêmes fonctions que le formulaire :
 * le texte ne peut pas diverger de la formule réellement appliquée.
 */
export function buildCalculatorExample(
  toolId: CalculatorMethodToolId,
  input: CalculatorExampleInput,
): CalculatorExample {
  const profile = describeProfile(input)

  if (toolId === 'bmr') {
    const { steps } = bmrSteps(input)
    const bmr = computeBmrRounded(input)
    return {
      profile,
      steps: [...steps, `Arrondi au kcal : ${int(bmr)} kcal/jour`],
      result: `${int(bmr)} kcal/jour`,
    }
  }

  if (toolId === 'dej') {
    const activityLevel = input.activityLevel ?? 'moderate'
    const { raw, steps } = bmrSteps(input)
    const { tdee } = computeMaintenanceTdee({ ...input, activityLevel })
    const multiplier = ACTIVITY_MULTIPLIERS[activityLevel]
    return {
      profile: describeProfile({ ...input, activityLevel }),
      steps: [
        ...steps,
        `DEJ = ${dec(raw)} × ${MULTIPLIER_FR.format(multiplier)} = ${dec(raw * multiplier)} kcal`,
        `Arrondi au kcal : ${int(tdee)} kcal/jour`,
      ],
      result: `${int(tdee)} kcal/jour`,
    }
  }

  const bmi = calculateBmi(input.weightKg, input.heightCm)
  const raw = calculateBodyFatPercentDeurenberg(input)
  const sexFactor = input.sex === 'male' ? 1 : 0
  const heightM = input.heightCm / 100
  return {
    profile,
    steps: [
      `IMC = ${dec(input.weightKg)} ÷ (${dec(heightM)} × ${dec(heightM)}) = ${dec(bmi)}`,
      `IMG = 1,2 × ${dec(bmi)} + 0,23 × ${input.age} − 10,8 × ${sexFactor} − 5,4 = ${dec(raw)} %`,
      `Arrondi à l’unité : ${formatBodyFatPercent(raw) ?? '—'}`,
    ],
    result: formatBodyFatPercent(raw) ?? '—',
  }
}
