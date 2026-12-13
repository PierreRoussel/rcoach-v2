import { OFFICIAL_SESSION_TEMPLATES } from '@/content/catalog/official-session-templates'

export type {
  CatalogSessionLevel,
  ManifestCatalogExercise,
  ManifestCatalogSessionTemplate,
} from '@/lib/catalog/session-template-types'

const templates = [...OFFICIAL_SESSION_TEMPLATES]

export function listManifestCatalogSessionTemplates() {
  return templates
}

export function listManifestCatalogSessionSlugs(): string[] {
  return templates.map((entry) => entry.slug)
}

export function getManifestCatalogSessionTemplate(slug: string) {
  return templates.find((entry) => entry.slug === slug)
}