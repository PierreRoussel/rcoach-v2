// Audit sécurité M3 : un visiteur anonyme ne doit pas obtenir la cartographie du schéma GraphQL.

export const ANONYMOUS_INTROSPECTION_QUERY = '{ __schema { queryType { name } } }'

/** Vrai si la réponse GraphQL contient le résultat d'une introspection. */
export function isIntrospectionOpen(payload) {
  return Boolean(payload?.data?.__schema)
}

/**
 * Envoie une introspection sans aucun en-tête d'authentification (rôle non authentifié Nhost)
 * et indique si le schéma a été renvoyé.
 */
export async function probeAnonymousIntrospection(endpoint, fetchImpl = fetch) {
  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: ANONYMOUS_INTROSPECTION_QUERY }),
  })

  let payload = null
  try {
    payload = await response.json()
  } catch {
    payload = null
  }

  return { open: isIntrospectionOpen(payload), status: response.status, payload }
}
