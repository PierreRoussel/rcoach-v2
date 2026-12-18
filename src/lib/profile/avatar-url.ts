/**
 * Normalisation des URL d'avatar côté client.
 *
 * Nhost Auth attribue aux comptes email une URL Gravatar (copiée dans
 * `profiles.avatar_url`) dont l'image par défaut générée masque les initiales.
 * Pour une URL Gravatar, on force `d=404` : un compte sans vrai Gravatar
 * renvoie une erreur d'image et l'avatar retombe sur les initiales.
 * Les autres URL (Google, storage Nhost…) sont renvoyées telles quelles.
 */

function isGravatarHost(hostname: string): boolean {
  const host = hostname.toLowerCase()
  return host === 'gravatar.com' || host.endsWith('.gravatar.com')
}

export function normalizeAvatarUrl(avatarUrl?: string | null): string | null {
  const trimmed = avatarUrl?.trim()
  if (!trimmed) return null

  let url: URL
  try {
    url = new URL(trimmed.startsWith('//') ? `https:${trimmed}` : trimmed)
  } catch {
    return trimmed
  }
  if (!isGravatarHost(url.hostname)) return trimmed

  url.searchParams.delete('default')
  url.searchParams.set('d', '404')
  return url.toString()
}
