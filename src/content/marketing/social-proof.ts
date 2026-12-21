/**
 * Preuve sociale de l'accueil. Valeurs réelles uniquement (fiche Google Play,
 * métriques admin) : tant qu'elles valent `null`, le bandeau reste masqué.
 * Ne jamais y mettre un chiffre estimé ou arrondi à la hausse.
 */
export type SocialProofFigures = {
  /** Note moyenne affichée sur la fiche Google Play (ex. 4.6). */
  playRating: number | null
  /** Nombre d'avis Google Play derrière cette note. */
  playReviewCount: number | null
  /** Nombre d'utilisateurs (comptes créés), tel que publié par l'équipe. */
  userCount: number | null
}

export const SOCIAL_PROOF: SocialProofFigures = {
  playRating: null,
  playReviewCount: null,
  userCount: null,
}

export type SocialProofItem = {
  id: 'play-rating' | 'users'
  value: string
  label: string
}

const numberFr = new Intl.NumberFormat('fr-FR')
const ratingFr = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

function isPositive(value: number | null): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
}

/** Éléments à afficher ; liste vide = bandeau masqué. */
export function socialProofItems(figures: SocialProofFigures = SOCIAL_PROOF): SocialProofItem[] {
  const items: SocialProofItem[] = []

  if (isPositive(figures.playRating) && figures.playRating <= 5) {
    const reviews = isPositive(figures.playReviewCount)
      ? ` (${numberFr.format(figures.playReviewCount)} avis)`
      : ''
    items.push({
      id: 'play-rating',
      value: `${ratingFr.format(figures.playRating)} / 5`,
      label: `sur Google Play${reviews}`,
    })
  }

  if (isPositive(figures.userCount)) {
    items.push({
      id: 'users',
      value: numberFr.format(Math.floor(figures.userCount)),
      label: 'utilisateurs',
    })
  }

  return items
}
