/** Couleurs du récap : variables CSS définies dans design-system/styles/recap.css. */
export const RC = {
  bg: 'var(--recap-bg)',
  tile: 'var(--recap-tile)',
  inset: 'var(--recap-inset)',
  text: 'var(--recap-text)',
  text2: 'var(--recap-text2)',
  text3: 'var(--recap-text3)',
  gold: 'var(--recap-gold)',
  /** Or lisible en texte (AA) : à préférer à `gold` pour un libellé. */
  goldText: 'var(--recap-gold-text)',
  orange: 'var(--recap-orange)',
  green: 'var(--recap-green)',
  blue: 'var(--recap-blue)',
  pink: 'var(--recap-pink)',
} as const

export const ZONE_COLORS = [RC.blue, RC.green, RC.gold, RC.orange, RC.pink] as const
export const ZONE_NAMES = ['Z1', 'Z2', 'Z3', 'Z4', 'Z5'] as const
export const ZONE_LABELS = ['Récup.', 'Endurance', 'Tempo', 'Seuil', 'Max'] as const

/** Couleur d'une barre « Muscles » selon le pourcentage. */
export function muscleColor(pct: number) {
  if (pct >= 75) return RC.orange
  if (pct >= 50) return RC.gold
  if (pct >= 30) return RC.green
  return RC.blue
}
