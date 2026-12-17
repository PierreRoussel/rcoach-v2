import { isOfflineLikeError } from '@/lib/graphql/nutrition-mutation-policy'

/**
 * Message utilisateur pour une requête en échec : jamais le texte technique
 * (souvent anglais, ex. « Failed to fetch »).
 */
export function describeQueryError(error: unknown, fallback = 'Chargement impossible.') {
  if (isOfflineLikeError(error)) {
    return 'Connexion impossible. Vérifiez votre réseau, puis réessayez.'
  }
  return fallback
}
