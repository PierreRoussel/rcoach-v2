import { HELP_SECTION_LABELS, helpSectionSchema, type HelpSection } from '@/lib/help/help-meta'

/**
 * Regroupe des pages d'aide par rubrique, dans l'ordre des rubriques (enum) ;
 * les rubriques vides sont omises, l'ordre des pages est conservé.
 */
export function groupHelpArticlesBySection<T extends { section: HelpSection }>(
  articles: T[],
): Array<{ section: HelpSection; label: string; articles: T[] }> {
  return helpSectionSchema.options
    .map((section) => ({
      section,
      label: HELP_SECTION_LABELS[section],
      articles: articles.filter((article) => article.section === section),
    }))
    .filter((group) => group.articles.length > 0)
}
