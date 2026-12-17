/**
 * Résumés textuels des graphiques (alternative pour lecteurs d'écran, WCAG 1.1.1).
 * Phrases courtes en français, calculées depuis les mêmes données que le graphique.
 */

export type ChartPoint = { label: string; value: number }

const NUMBER = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 })

function withUnit(value: number, unit?: string): string {
  const formatted = NUMBER.format(value)
  return unit ? `${formatted}\u00a0${unit}` : formatted
}

function signed(value: number, unit?: string): string {
  if (value === 0) {
    return 'stable'
  }
  const sign = value > 0 ? '+' : '−'
  return `${sign}${withUnit(Math.abs(value), unit)}`
}

/** Série temporelle : premier et dernier point, écart, minimum et maximum. */
export function summarizeTrend({
  title,
  unit,
  points,
}: {
  title: string
  unit?: string
  points: readonly ChartPoint[]
}): string {
  const valid = points.filter((point) => Number.isFinite(point.value))
  if (valid.length === 0) {
    return `${title} : aucune donnée.`
  }
  const first = valid[0]!
  const last = valid[valid.length - 1]!
  if (valid.length === 1) {
    return `${title} : ${withUnit(first.value, unit)} (${first.label}).`
  }
  const values = valid.map((point) => point.value)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const delta = Math.round((last.value - first.value) * 10) / 10
  return (
    `${title} : ${valid.length} points, de ${withUnit(first.value, unit)} (${first.label}) ` +
    `à ${withUnit(last.value, unit)} (${last.label}), évolution ${signed(delta, unit)}. ` +
    `Minimum ${withUnit(min, unit)}, maximum ${withUnit(max, unit)}.`
  )
}

/** Répartition (radar, barres par catégorie) : catégories triées par valeur décroissante. */
export function summarizeDistribution({
  title,
  unit,
  items,
  limit = 8,
}: {
  title: string
  unit?: string
  items: readonly ChartPoint[]
  limit?: number
}): string {
  const valid = items.filter((item) => Number.isFinite(item.value) && item.value > 0)
  if (valid.length === 0) {
    return `${title} : aucune donnée.`
  }
  const sorted = [...valid].sort((a, b) => b.value - a.value)
  const shown = sorted.slice(0, limit).map((item) => `${item.label} ${withUnit(item.value, unit)}`)
  const rest = sorted.length - shown.length
  return `${title} : ${shown.join(', ')}${rest > 0 ? ` et ${rest} autre${rest > 1 ? 's' : ''}` : ''}.`
}
