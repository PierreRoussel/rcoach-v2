import { CATALOG_TEMPLATE_CAP_MESSAGE } from '@/lib/catalog/catalog-import-errors'
import { getGraphqlErrorMessage } from '@/lib/graphql/schema-errors'

export const TEMPLATE_CREATE_SERVER_ERROR_MESSAGE =
  'Impossible de créer le modèle pour le moment (erreur serveur). Réessayez plus tard.'

/** Erreur de création de modèle : `capReached` permet d'ouvrir la modale Premium. */
export class TemplateCreateError extends Error {
  readonly capReached: boolean

  constructor(message: string, capReached = false) {
    super(message)
    this.name = 'TemplateCreateError'
    this.capReached = capReached
  }
}

/** Traduit les erreurs Hasura de création d'un modèle vide en message français. */
export function toTemplateCreateError(error: unknown): TemplateCreateError {
  const message = getGraphqlErrorMessage(error)

  if (message.includes('free_template_cap_reached')) {
    return new TemplateCreateError(CATALOG_TEMPLATE_CAP_MESSAGE, true)
  }

  if (message.toLowerCase().includes('database query error')) {
    return new TemplateCreateError(TEMPLATE_CREATE_SERVER_ERROR_MESSAGE)
  }

  return new TemplateCreateError(message || 'Impossible de créer le modèle.')
}
