import type { NhostClient } from '@nhost/nhost-js'

import { isCatalogSessionTemplatesMissingError } from '@/lib/catalog/catalog-schema-errors'
import { mergeCatalogViews, type CatalogSessionTemplateView } from '@/lib/catalog/session-templates'
import {
  GET_CATALOG_SESSION_TEMPLATE_BY_SLUG,
  LIST_CATALOG_BROWSE,
  LIST_PUBLISHED_CATALOG_SESSION_TEMPLATES,
  type CatalogCategoryRow,
  type CatalogCollectionRow,
  type CatalogSessionTemplate,
  type CatalogSessionTemplateDetail,
  type CatalogSessionTemplateV2,
} from '@/lib/graphql/operations'
import { publicGraphqlRequestWithLineEquipmentFallback } from '@/lib/graphql/line-equipment-request'
import { graphqlRequest } from '@/lib/graphql/request'
import { isGraphqlMissingFieldError } from '@/lib/graphql/schema-errors'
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
export type CatalogBrowseData = {
  categories: CatalogCategoryRow[]
  collections: CatalogCollectionRow[]
  templates: CatalogSessionTemplateView[]
  /** Faux tant que la migration catalogue v2 n'est pas déployée (catégories absentes). */
  hasTaxonomy: boolean
}

function isCatalogV2MissingError(error: unknown): boolean {
  return ['catalog_categories', 'catalog_collections', 'category_slug'].some((field) =>
    isGraphqlMissingFieldError(error, field),
  )
}

/** Accueil du catalogue : catégories + collections + séances ; repli sur la liste v1. */
export async function fetchCatalogBrowse(nhost: NhostClient): Promise<CatalogBrowseData> {
  try {
    const data = await graphqlRequest<{
      catalog_categories: CatalogCategoryRow[]
      catalog_collections: CatalogCollectionRow[]
      catalog_session_templates: CatalogSessionTemplateV2[]
    }>(nhost, LIST_CATALOG_BROWSE)

    return {
      categories: data.catalog_categories,
      collections: data.catalog_collections,
      templates: mergeCatalogViews(data.catalog_session_templates, true),
      hasTaxonomy: true,
    }
  } catch (error) {
    if (!isCatalogV2MissingError(error) && !shouldFallbackToManifest(error)) {
      throw error
    }
    return {
      categories: [],
      collections: [],
      templates: await fetchPublishedCatalogSessionTemplates(nhost),
      hasTaxonomy: false,
    }
  }
}
