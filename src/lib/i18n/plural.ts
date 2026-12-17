/**
 * Accord en nombre (français) : 0 et 1 au singulier, à partir de 2 au pluriel.
 * Remplace les « séance(s) » / « exercice(s) » dans l'UI.
 */
export function pluralWord(count: number, singular: string, plural = `${singular}s`): string {
  return Math.abs(count) >= 2 ? plural : singular
}

/** « 3 séances », « 1 séance », « 1 250 séries » (nombre formaté fr-FR). */
export function countLabel(count: number, singular: string, plural = `${singular}s`): string {
  return `${count.toLocaleString('fr-FR')} ${pluralWord(count, singular, plural)}`
}
