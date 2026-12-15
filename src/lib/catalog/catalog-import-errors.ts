import { FREE_WORKOUT_TEMPLATES } from '@/lib/subscription/entitlements'
import { getGraphqlErrorMessage } from '@/lib/graphql/schema-errors'

export const CATALOG_TEMPLATE_CAP_MESSAGE = `Limite de ${FREE_WORKOUT_TEMPLATES} modèles atteinte en offre gratuite. Passez Premium ou supprimez un modèle pour en ajouter un.`

export const CATALOG_NOT_DEPLOYED_MESSAGE =
  'Catalogue officiel non déployé sur le backend. Réessayez après le déploiement Nhost.'

/** Erreur d'import catalogue : `capReached` permet d'ouvrir la modale Premium. */
export class CatalogImportError extends Error {
  readonly capReached: boolean

  constructor(message: string, capReached = false) {
    super(message)
    this.name = 'CatalogImportError'
    this.capReached = capReached
  }
}

/** Traduit les exceptions SQL de `import_catalog_template` en messages français. */
export function toCatalogImportError(error: unknown): CatalogImportError {
  const message = getGraphqlErrorMessage(error)

  if (message.includes('free_template_cap_reached')) {
    return new CatalogImportError(CATALOG_TEMPLATE_CAP_MESSAGE, true)
  }

  if (message.includes('catalog_template_not_found') || message.includes('catalog_source_missing')) {
    return new CatalogImportError("Ce modèle n'est plus disponible dans le catalogue.")
  }

  if (message.includes('Not authenticated')) {
    return new CatalogImportError('Session expirée : reconnectez-vous pour ajouter ce modèle.')
  }

  if (message.toLowerCase().includes('database query error')) {
    return new CatalogImportError(
      "Impossible d'ajouter le modèle pour le moment (erreur serveur). Réessayez plus tard.",
    )
  }

  return new CatalogImportError(message || "Impossible d'ajouter le modèle.")
}
