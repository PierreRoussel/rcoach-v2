/**
 * Lien `mailto:` avec sujet et corps préremplis. L'adresse est encodée (le `@` reste
 * lisible) : `?`, `&` ou `#` dans l'adresse ne peuvent pas ajouter d'autres champs.
 */
export function buildMailto(email: string, params: { subject?: string; body?: string } = {}): string {
  const address = encodeURIComponent(email.trim()).replaceAll('%40', '@')
  const query = Object.entries(params)
    .filter(([, value]) => value)
    .map(([key, value]) => `${key}=${encodeURIComponent(value as string)}`)
    .join('&')
  return `mailto:${address}${query ? `?${query}` : ''}`
}
