import type { NhostClient } from '@nhost/nhost-js'

import { isCatalogSessionTemplatesMissingError } from '@/lib/catalog/catalog-schema-errors'
import { mergeCatalogViews } from '@/lib/catalog/session-templates'
import {
  GET_CATALOG_SESSION_TEMPLATE_BY_SLUG,
  LIST_PUBLISHED_CATALOG_SESSION_TEMPLATES,
  type CatalogSessionTemplate,
  type CatalogSessionTemplateDetail,
} from '@/lib/graphql/operations'
import { publicGraphqlRequestWithLineEquipmentFallback } from '@/lib/graphql/line-equipment-request'
import { graphqlRequest } from '@/lib/graphql/request'
function shouldFallbackToManifest(error: unknown): boolean {
  if (isCatalogSessionTemplatesMissingError(error)) {
    return true
  }

  if (error instanceof Error && error.message.includes('Configuration Nhost manquante')) {
    return true
  }

  return false
}

export async function fetchPublishedCatalogSessionTemplates(nhost?: NhostClient) {
  try {
    const data = nhost
      ? await graphqlRequest<{ catalog_session_templates: CatalogSessionTemplate[] }>(
          nhost,
          LIST_PUBLISHED_CATALOG_SESSION_TEMPLATES,
        )
      : await publicGraphqlRequestWithLineEquipmentFallback<{
          catalog_session_templates: CatalogSessionTemplate[]
        }>(LIST_PUBLISHED_CATALOG_SESSION_TEMPLATES)

    return mergeCatalogViews(data.catalog_session_templates, true)
  } catch (error) {
    if (shouldFallbackToManifest(error)) {
      return mergeCatalogViews([], true)
    }

    throw error
  }
}

export async function fetchCatalogSessionTemplateDetailBySlug(
  slug: string,
  nhost?: NhostClient,
) {
  try {
    const data = nhost
      ? await graphqlRequest<{
          catalog_session_templates: CatalogSessionTemplateDetail[]
        }>(nhost, GET_CATALOG_SESSION_TEMPLATE_BY_SLUG, { slug })
      : await publicGraphqlRequestWithLineEquipmentFallback<{
          catalog_session_templates: CatalogSessionTemplateDetail[]
        }>(GET_CATALOG_SESSION_TEMPLATE_BY_SLUG, { slug })

    return data.catalog_session_templates[0] ?? null
  } catch (error) {
    if (shouldFallbackToManifest(error)) {
      return null
    }

    throw error
  }
}

export async function fetchCatalogTemplateForPublicSeo(slug: string) {
  return fetchCatalogSessionTemplateDetailBySlug(slug)
}