function plural(count: number, word: string) {
  return `${count} ${word}${count > 1 ? 's' : ''}`
}

/**
 * Texte de la confirmation « Terminer la séance ? » (séance circuit/série) :
 * signale les séries non validées, perdues à l'enregistrement.
 */
export function describeFinishConfirmation(completedSets: number, plannedSets: number) {
  const saved = `Votre séance sera enregistrée avec les séries validées (${plural(completedSets, 'série')}).`
  const remaining = Math.max(0, plannedSets - completedSets)
  if (remaining === 0) {
    return { saved, remaining, warning: null }
  }
  const warning =
    remaining === 1
      ? 'Il reste 1 série non validée : elle ne sera pas enregistrée.'
      : `Il reste ${remaining} séries non validées : elles ne seront pas enregistrées.`
  return { saved, remaining, warning }
}
