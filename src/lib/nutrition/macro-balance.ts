import { MACRO_NUTRIENT_LABELS, type MacroNutrient } from '@/lib/nutrition/macro-visuals'

/** Écart (g) en dessous duquel l'objectif d'un macro est considéré atteint. */
const MACRO_REACHED_TOLERANCE_G = 0.5

export type MacroBalance =
  | { kind: 'none' }
  | { kind: 'reached' }
  | { kind: 'remaining'; grams: number }
  | { kind: 'over'; grams: number }

/** Reste (ou dépassement) d'un macro par rapport à sa cible, arrondi au gramme. */
export function resolveMacroBalance(current: number, target: number): MacroBalance {
  const safeCurrent = Number.isFinite(current) ? current : 0
  if (!Number.isFinite(target) || target <= 0) {
    return { kind: 'none' }
  }

  const delta = target - safeCurrent
  if (Math.abs(delta) < MACRO_REACHED_TOLERANCE_G) {
    return { kind: 'reached' }
  }

  return delta > 0
    ? { kind: 'remaining', grams: Math.round(delta) }
    : { kind: 'over', grams: Math.round(-delta) }
}

/** Libellé court sous la barre : « Reste 42 g », « 12 g en trop », « Objectif atteint ». */
export function formatMacroBalanceShort(balance: MacroBalance): string | null {
  switch (balance.kind) {
    case 'remaining':
      return `Reste ${balance.grams} g`
    case 'over':
      return `${balance.grams} g en trop`
    case 'reached':
      return 'Objectif atteint'
    default:
      return null
  }
}

/** Phrase complète (lecteur d'écran) : « Il vous reste 42 g de protéines. » */
export function formatMacroBalanceSentence(macro: MacroNutrient, balance: MacroBalance): string | null {
  const label = MACRO_NUTRIENT_LABELS[macro].toLowerCase()

  switch (balance.kind) {
    case 'remaining':
      return `Il vous reste ${balance.grams} g de ${label}.`
    case 'over':
      return `${balance.grams} g de ${label} au-dessus de l'objectif.`
    case 'reached':
      return `Objectif de ${label} atteint.`
    default:
      return null
  }
}
