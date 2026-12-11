const COPY_SUFFIX = ' (copie)'

/** Builds a French display name for a duplicated séance/modèle. */
export function buildDuplicateTemplateName(name: string): string {
  const trimmed = name.trim() || 'Séance'

  if (trimmed.endsWith(COPY_SUFFIX)) {
    return trimmed
  }

  return `${trimmed}${COPY_SUFFIX}`
}
