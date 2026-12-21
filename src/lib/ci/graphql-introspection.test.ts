import { describe, expect, it, vi } from 'vitest'

import {
  ANONYMOUS_INTROSPECTION_QUERY,
  isIntrospectionOpen,
  probeAnonymousIntrospection,
} from '../../../scripts/lib/graphql-introspection.mjs'

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('isIntrospectionOpen', () => {
  it('détecte un schéma renvoyé', () => {
    expect(isIntrospectionOpen({ data: { __schema: { queryType: { name: 'query_root' } } } })).toBe(
      true,
    )
  })

  it('considère une erreur GraphQL comme fermée', () => {
    expect(
      isIntrospectionOpen({
        errors: [{ message: 'field "__schema" not found in type: \'query_root\'' }],
      }),
    ).toBe(false)
    expect(isIntrospectionOpen({ data: null })).toBe(false)
    expect(isIntrospectionOpen(null)).toBe(false)
  })
})

describe('probeAnonymousIntrospection', () => {
  it("n'envoie aucun en-tête d'authentification", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ errors: [{ message: 'denied' }] }))

    const result = await probeAnonymousIntrospection('https://example.test/v1', fetchImpl)

    expect(result.open).toBe(false)
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    const headers = init.headers as Record<string, string>
    expect(Object.keys(headers).map((key) => key.toLowerCase())).toEqual(['content-type'])
    expect(JSON.parse(init.body as string)).toEqual({ query: ANONYMOUS_INTROSPECTION_QUERY })
  })

  it("signale l'introspection anonyme ouverte", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ data: { __schema: { queryType: { name: 'query_root' } } } }),
    )

    const result = await probeAnonymousIntrospection('https://example.test/v1', fetchImpl)

    expect(result).toMatchObject({ open: true, status: 200 })
  })

  it('tolère une réponse non JSON', async () => {
    const fetchImpl = vi.fn(async () => new Response('Bad Gateway', { status: 502 }))

    const result = await probeAnonymousIntrospection('https://example.test/v1', fetchImpl)

    expect(result).toMatchObject({ open: false, status: 502, payload: null })
  })
})
