import { isGraphqlMissingFieldError } from '@/lib/graphql/schema-errors'

export function isCatalogSessionTemplatesMissingError(error: unknown): boolean {
  return (
    isGraphqlMissingFieldError(error, 'catalog_session_templates') ||
    isGraphqlMissingFieldError(error, 'import_catalog_template')
  )
}