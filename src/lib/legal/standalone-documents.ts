import { LEGAL_PATHS } from '@/lib/legal/config'

const STANDALONE_DOCUMENT_PATHS = new Set<string>([
  LEGAL_PATHS.help,
  LEGAL_PATHS.about,
  LEGAL_PATHS.privacy,
  LEGAL_PATHS.terms,
  LEGAL_PATHS.cgv,
  LEGAL_PATHS.mentions,
  LEGAL_PATHS.accountDeletion,
  LEGAL_PATHS.healthConnect,
])

export function normalizeDocumentPath(path: string) {
  return path.startsWith('/') ? path : `/${path}`
}

/** Sous-pages publiques traitées comme documents (centre d'aide : `/help/coach/...`). */
const STANDALONE_DOCUMENT_PREFIXES = [`${LEGAL_PATHS.help}/`]

export function isStandaloneDocumentPath(path: string) {
  const normalized = normalizeDocumentPath(path).split(/[?#]/)[0]!
  return (
    STANDALONE_DOCUMENT_PATHS.has(normalized) ||
    STANDALONE_DOCUMENT_PREFIXES.some((prefix) => normalized.startsWith(prefix))
  )
}

export function standaloneDocumentHref(
  path: string,
  options?: { fromApp?: boolean },
) {
  const normalized = normalizeDocumentPath(path)
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://rcoach.fr'
  const url = new URL(normalized, origin)

  if (options?.fromApp) {
    url.searchParams.set('from', 'app')
  }

  return url.toString()
}

export function openStandaloneDocument(
  path: string,
  options?: { fromApp?: boolean },
) {
  window.open(
    standaloneDocumentHref(path, options),
    '_blank',
    'noopener,noreferrer',
  )
}
