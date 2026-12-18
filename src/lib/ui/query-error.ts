import { isOfflineLikeError } from '@/lib/graphql/nutrition-mutation-policy'

/**
 * Message utilisateur pour une requête en échec : jamais le texte technique
 * (souvent anglais, ex. « Failed to fetch »).
 */
export function describeQueryError(error: unknown, fallback = 'Chargement impossible.') {
  if (isOfflineLikeError(error)) {
    return 'Connexion impossible. Vérifiez votre réseau, puis réessayez.'
  }
  return fallback
}

// Messages techniques (Hasura, réseau, JS) jamais montrés tels quels : souvent en
// anglais, parfois du JSON. Les messages métier levés par l'app restent affichés.
const TECHNICAL_ERROR_PATTERNS: RegExp[] = [
  /^\s*[[{]/,
  /graphql|hasura|postgres|jwt|json/i,
  /field ['"].+['"] not found|not found in type|no (mutations|queries) exist/i,
  /permission (has failed|denied)|check constraint|constraint-violation|violation|duplicate key|violates/i,
  /database query error|invalid input syntax|unexpected (token|value|error)|validation-failed/i,
  /unauthori[sz]ed|forbidden|internal server error|bad request|status code \d|request failed/i,
  /typeerror|referenceerror|syntaxerror|cannot read propert|is not a function|undefined|\bnull\b/i,
]

export function isTechnicalErrorMessage(message: string): boolean {
  return !message.trim() || TECHNICAL_ERROR_PATTERNS.some((pattern) => pattern.test(message))
}

/**
 * Message utilisateur pour une action en échec (enregistrement, suppression…) :
 * garde le message métier de l'app, remplace le texte technique par `fallback`
 * et les coupures réseau par un message de connexion.
 */
export function describeActionError(error: unknown, fallback: string): string {
  if (isOfflineLikeError(error)) {
    return 'Connexion impossible. Vérifiez votre réseau, puis réessayez.'
  }
  if (error instanceof Error && !isTechnicalErrorMessage(error.message)) {
    return error.message
  }
  return fallback
}
