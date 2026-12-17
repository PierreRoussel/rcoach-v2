import { FREE_WORKOUT_TEMPLATES } from '@/lib/subscription/entitlements'
import { getGraphqlErrorMessage } from '@/lib/graphql/schema-errors'

export const CATALOG_TEMPLATE_CAP_MESSAGE = `Limite de ${FREE_WORKOUT_TEMPLATES} modèles atteinte en offre gratuite. Passez Premium ou supprimez un modèle pour en ajouter un.`

export const CATALOG_NOT_DEPLOYED_MESSAGE =
  'Catalogue officiel non déployé sur le backend. Réessayez après le déploiement Nhost.'

export const CATALOG_PREMIUM_REQUIRED_MESSAGE = 'Cette séance est réservée aux abonnés Premium.'

/** Erreur d'import catalogue : `capReached` / `premiumRequired` permettent d'orienter vers Premium. */
export class CatalogImportError extends Error {
  readonly capReached: boolean
  readonly premiumRequired: boolean

  constructor(message: string, capReached = false, premiumRequired = false) {
    super(message)
    this.name = 'CatalogImportError'
    this.capReached = capReached
    this.premiumRequired = premiumRequired
  }
}

/** Traduit les exceptions SQL de `import_catalog_template` en messages français. */
export function toCatalogImportError(error: unknown): CatalogImportError {
  const message = getGraphqlErrorMessage(error)

  if (message.includes('free_template_cap_reached')) {
    return new CatalogImportError(CATALOG_TEMPLATE_CAP_MESSAGE, true)
  }

  if (message.includes('catalog_template_premium_required')) {
    return new CatalogImportError(CATALOG_PREMIUM_REQUIRED_MESSAGE, false, true)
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
