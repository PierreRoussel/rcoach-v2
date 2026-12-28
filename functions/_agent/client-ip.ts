import { createHmac } from 'node:crypto'
import { isIP } from 'node:net'

type Headers = Record<string, string | string[] | undefined>

/** Réseaux privés, boucle locale, lien local, CGNAT interne : jamais un vrai client. */
const NON_PUBLIC =
  /^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1?$|f[cd]|fe[89ab])/i

/**
 * Première adresse publique de `x-forwarded-for`, `null` si aucune n'est exploitable.
 * Nhost ne documente pas la chaîne de proxys : l'adresse sert à limiter le débit,
 * jamais à authentifier. On n'utilise ni la dernière adresse ni `x-real-ip`, qui
 * peuvent être celles d'un proxy commun à tous les utilisateurs.
 */
export function readPublicClientIp(headers: Headers): string | null {
  const raw = headers['x-forwarded-for']
  const chain = (Array.isArray(raw) ? raw.join(',') : (raw ?? '')).split(',')
  for (const entry of chain) {
    const address = entry.trim().replace(/^::ffff:(?=\d+\.)/i, '')
    if (isIP(address) && !NON_PUBLIC.test(address)) return address.toLowerCase()
  }
  return null
}

/**
 * Clé de limitation par adresse, `null` sans adresse exploitable : l'appelant ne doit
 * alors PAS limiter, un compteur commun bloquerait tout le monde. L'adresse n'est jamais
 * stockée : empreinte HMAC, effacée avec les fenêtres expirées.
 */
export function clientIpRateLimitKey(scope: string, headers: Headers): string | null {
  const ip = readPublicClientIp(headers)
  if (!ip) return null
  const pepper =
    process.env.NHOST_ADMIN_SECRET ?? process.env.CODEGEN_HASURA_ADMIN_SECRET ?? 'rcoach'
  return `${scope}:ip:${createHmac('sha256', pepper).update(ip).digest('hex').slice(0, 32)}`
}
