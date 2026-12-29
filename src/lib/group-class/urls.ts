import { resolvePublicAppOrigin } from '@/lib/app/public-origin'

const CHECK_IN_PATH = '/cours/presence/'

export function groupClassUrl(token: string, sessionId?: string): string {
  return `${resolvePublicAppOrigin()}/cours/${token}${sessionId ? `?seance=${sessionId}` : ''}`
}

/** Entrée d'un live. L'adresse ne donne aucun droit : il faut une réservation, ou l'accord du coach. */
export function liveUrl(sessionId: string): string {
  return `${resolvePublicAppOrigin()}/live/${sessionId}`
}

/** Affichage court : « rcoach.fr/cours/7hK2pQ ». */
export function shortUrl(url: string): string {
  return url.replace(/^https?:\/\//, '')
}

/** Contenu du QR code d'arrivée : une page, pour l'appareil photo d'un téléphone sans l'app. */
export function checkInUrl(token: string): string {
  return `${resolvePublicAppOrigin()}${CHECK_IN_PATH}${token}`
}

/** Jeton d'un QR code scanné, ou `null` si ce n'est pas un QR de cours. */
export function checkInTokenFromScan(text: string): string | null {
  const match = /\/cours\/presence\/([A-Za-z0-9_-]{8,64})\/?(?:[?#].*)?$/.exec(text.trim())
  return match?.[1] ?? null
}

export function mapUrl(venue: string, address: string): string {
  const query = [venue, address].filter(Boolean).join(', ')
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)
}

/** Chemin interne d'un lien de cours ouvert depuis Android (App Link), sinon `null`. */
export function groupClassPathFromUrl(url: string): string | null {
  try {
    const { hostname, pathname, search } = new URL(url)
    return hostname === 'rcoach.fr' && pathname.startsWith('/cours/') ? pathname + search : null
  } catch {
    return null
  }
}
