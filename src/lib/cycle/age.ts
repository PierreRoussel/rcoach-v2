/** Âge minimum de la politique de confidentialité. */
export const MIN_AGE = 16
export const ADULT_AGE = 18

/** Avant 18 ans, le suivi ne parle ni de calories ni de poids. Âge inconnu : confirmé à l'activation. */
export const isMinor = (age: number | null | undefined) => age != null && age < ADULT_AGE
