const PLACEHOLDER_SIRET = 'SIRET à compléter'

export const LEGAL_PUBLISHER_NAME =
  import.meta.env.VITE_LEGAL_PUBLISHER_NAME ?? 'RCoach'

export const LEGAL_PUBLISHER_ADDRESS =
  import.meta.env.VITE_LEGAL_PUBLISHER_ADDRESS ??
  '10 Grand Place, 62760 Pas-en-Artois, France'

export const LEGAL_SIREN =
  import.meta.env.VITE_LEGAL_SIREN ?? '917869810'

export const LEGAL_SIRET =
  import.meta.env.VITE_LEGAL_SIRET ?? '91786981000015'

export const LEGAL_VAT_NUMBER =
  import.meta.env.VITE_LEGAL_VAT_NUMBER ?? 'FR20917869810'

export const LEGAL_COMPANY_FORM =
  import.meta.env.VITE_LEGAL_COMPANY_FORM ?? 'Entrepreneur individuel'

export const LEGAL_ACTIVITY =
  import.meta.env.VITE_LEGAL_ACTIVITY ?? 'Programmation informatique (6201Z)'

export const LEGAL_FOUNDED_AT =
  import.meta.env.VITE_LEGAL_FOUNDED_AT ?? '27 juillet 2022'

export const LEGAL_HOSTING = 'Nhost Cloud (EU) · Cloudflare Pages'

/** Variable d'environnement optionnelle : `null` si absente ou vide (rendu conditionnel). */
export function optionalLegalEnv(value: string | undefined): string | null {
  const trimmed = value?.trim()
  return trimmed ? trimmed : null
}

/** Directeur de la publication (LCEN art. 6-III). Non affiché tant qu'il n'est pas renseigné. */
export const LEGAL_PUBLICATION_DIRECTOR = optionalLegalEnv(
  import.meta.env.VITE_LEGAL_PUBLICATION_DIRECTOR,
)

export type LegalHost = {
  name: string
  service: string
  address: string | null
  phone: string | null
}

/**
 * Hébergeurs (LCEN art. 6-III). Adresse Cloudflare : siège social public de
 * Cloudflare, Inc. Nhost : raison sociale et adresse de ses conditions d'utilisation
 * (https://nhost.io/legal/terms-of-service, lues le 28/12/2026).
 */
export const LEGAL_HOSTS: LegalHost[] = [
  {
    name: 'Cloudflare, Inc.',
    service: 'hébergement du site et de l’application web (Cloudflare Pages)',
    address: '101 Townsend St, San Francisco, CA 94107, États-Unis',
    phone: optionalLegalEnv(import.meta.env.VITE_LEGAL_HOST_CLOUDFLARE_PHONE),
  },
  {
    name: optionalLegalEnv(import.meta.env.VITE_LEGAL_HOST_NHOST_NAME) ?? 'Nhost AB',
    service: 'base de données, authentification, stockage et fonctions (Nhost Cloud, région UE)',
    address:
      optionalLegalEnv(import.meta.env.VITE_LEGAL_HOST_NHOST_ADDRESS) ??
      'Tallåsstigen 4, 141 71 Segeltorp, Suède',
    phone: optionalLegalEnv(import.meta.env.VITE_LEGAL_HOST_NHOST_PHONE),
  },
]

export type LegalMediator = {
  name: string
  url: string | null
  address: string | null
}

/** Médiateur de la consommation (C. conso. L612-1). Section CGV masquée tant qu'il n'est pas désigné. */
export const LEGAL_MEDIATOR: LegalMediator | null = (() => {
  const name = optionalLegalEnv(import.meta.env.VITE_LEGAL_MEDIATOR_NAME)
  if (!name) {
    return null
  }
  return {
    name,
    url: optionalLegalEnv(import.meta.env.VITE_LEGAL_MEDIATOR_URL),
    address: optionalLegalEnv(import.meta.env.VITE_LEGAL_MEDIATOR_ADDRESS),
  }
})()

export const SUPPORT_EMAIL =
  import.meta.env.VITE_SUPPORT_EMAIL ?? 'support@rcoach.fr'

export const LEGAL_BASE_URL =
  import.meta.env.VITE_LEGAL_BASE_URL ?? 'https://rcoach.fr'

export const APP_VERSION = import.meta.env.VITE_APP_VERSION ?? '0.1.0'

export const LEGAL_LAST_UPDATED = '28 décembre 2026'

export const LEGAL_PATHS = {
  privacy: '/legal/privacy',
  terms: '/legal/terms',
  cgv: '/legal/cgv',
  mentions: '/legal/mentions-legales',
  accountDeletion: '/legal/suppression-compte',
  healthConnect: '/legal/health-connect',
  help: '/help',
  about: '/about',
} as const

function formatGroupedDigits(value: string, groups: number[]) {
  const digits = value.replace(/\D/g, '')
  let offset = 0
  const parts: string[] = []

  for (const size of groups) {
    const chunk = digits.slice(offset, offset + size)
    if (!chunk) {
      break
    }
    parts.push(chunk)
    offset += size
  }

  return parts.length > 0 ? parts.join(' ') : value
}

export function formatLegalSiren(value = LEGAL_SIREN) {
  return formatGroupedDigits(value, [3, 3, 3])
}

export function formatLegalSiret(value = LEGAL_SIRET) {
  return formatGroupedDigits(value, [3, 3, 3, 5])
}

export function isLegalConfigComplete() {
  return (
    LEGAL_SIRET !== PLACEHOLDER_SIRET &&
    LEGAL_PUBLISHER_ADDRESS !== 'Adresse à compléter' &&
    Boolean(LEGAL_SIREN) &&
    Boolean(LEGAL_VAT_NUMBER)
  )
}

export function legalUrl(path: string) {
  const normalized = path.startsWith('/') ? path : `/${path}`
  return `${LEGAL_BASE_URL.replace(/\/$/, '')}${normalized}`
}

export function supportMailto(subject?: string) {
  const params = new URLSearchParams()
  if (subject) {
    params.set('subject', subject)
  }
  const query = params.toString()
  return `mailto:${SUPPORT_EMAIL}${query ? `?${query}` : ''}`
}
