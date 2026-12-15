import type { NhostClient } from '@nhost/nhost-js'

import { getGeneratorTemplateBySlug } from '@/lib/catalog/workout-generator'
import {
  clearPendingCatalogSlug,
  setCatalogImportToastMessage,
} from '@/lib/catalog/workout-generator-storage'
import { IMPORT_CATALOG_SESSION_TEMPLATE } from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { isGraphqlMissingFieldError } from '@/lib/graphql/schema-errors'

export type CatalogImportOutcome =
  | { status: 'imported'; templateId: string; titleFr: string }
  | { status: 'pending_catalog_rpc'; slug: string; titleFr: string }
  | { status: 'no_slug' }

async function importCatalogTemplateByRpc(
  nhost: NhostClient,
  slug: string,
): Promise<string | null> {
  try {
    const data = await graphqlRequest<{
      import_catalog_template: { id: string } | null
    }>(nhost, IMPORT_CATALOG_SESSION_TEMPLATE, { slug })
    return data.import_catalog_template?.id ?? null
  } catch (error) {
    if (isGraphqlMissingFieldError(error, 'import_catalog_template')) {
      return null
    }
    throw error
  }
}

/**
 * Consomme le slug en sessionStorage après auth et tente l’import catalogue.
 * Si la RPC catalogue n’est pas encore déployée, conserve le message toast pour plus tard.
 */
export async function runPostLoginCatalogImport(
  nhost: NhostClient,
  slug: string | null,
): Promise<CatalogImportOutcome> {
  if (!slug) {
    return { status: 'no_slug' }
  }

  const display = getGeneratorTemplateBySlug(slug)
  const titleFr = display?.titleFr ?? 'Modèle recommandé'

  const templateId = await importCatalogTemplateByRpc(nhost, slug)

  if (templateId) {
    clearPendingCatalogSlug()
    setCatalogImportToastMessage(`« ${titleFr} » a été ajouté à vos modèles.`)
    return { status: 'imported', templateId, titleFr }
  }

  // RPC catalogue (spec session-templates) pas encore en prod : ne pas effacer le slug.
  setCatalogImportToastMessage(
    `Votre programme « ${titleFr} » sera importé dès que le catalogue officiel sera activé.`,
  )
  return { status: 'pending_catalog_rpc', slug, titleFr }
}