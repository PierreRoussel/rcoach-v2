import { describe, expect, it, vi } from 'vitest'

import { OFFICIAL_SESSION_TEMPLATES } from '@/content/catalog/official-session-templates'

import {
  CATALOG_SESSION_SLUGS,
  catalogSessionGraphqlEndpoint,
  fetchCatalogSessionPrerenderPaths,
  fetchPublishedCatalogSessionSlugs,
  mergeCatalogSessionSlugs,
} from '../../../scripts/lib/catalog-session-slugs.mjs'

const ENV = { VITE_NHOST_SUBDOMAIN: 'abc', VITE_NHOST_REGION: 'eu-central-1' }
const silentLogger = { warn: vi.fn() }

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function fetchReturning(response: Response | Error) {
  return vi.fn<typeof fetch>(async () => {
    if (response instanceof Error) {
      throw response
    }
    return response
  })
}

describe('mergeCatalogSessionSlugs', () => {
  it('keeps the static fallback first, then appends published slugs without duplicates', () => {
    expect(
      mergeCatalogSessionSlugs(['haut-du-corps-intermediaire-40', 'jambes-avance-45'], [
        'full-body-debutant-30',
        'haut-du-corps-intermediaire-40',
      ]),
    ).toEqual(['full-body-debutant-30', 'haut-du-corps-intermediaire-40', 'jambes-avance-45'])
  })

  it('falls back to the static list when the fetch failed', () => {
    expect(mergeCatalogSessionSlugs(null)).toEqual(CATALOG_SESSION_SLUGS)
  })

  it('drops empty, non-string and non-slug values, and trims whitespace', () => {
    expect(
      mergeCatalogSessionSlugs([' dos-30 ', '', null, 42, 'Mauvais Slug', '../etc', 'a--b'], []),
    ).toEqual(['dos-30'])
  })
})

describe('static fallback', () => {
  it('stays aligned with the bundled official session templates', () => {
    expect([...CATALOG_SESSION_SLUGS].sort()).toEqual(
      OFFICIAL_SESSION_TEMPLATES.map((template) => template.slug).sort(),
    )
  })
})

describe('catalogSessionGraphqlEndpoint', () => {
  it('builds the public Hasura endpoint from Nhost env vars', () => {
    expect(catalogSessionGraphqlEndpoint(ENV)).toBe(
      'https://abc.graphql.eu-central-1.nhost.run/v1',
    )
  })

  it('returns null without a subdomain', () => {
    expect(catalogSessionGraphqlEndpoint({ VITE_NHOST_SUBDOMAIN: '  ' })).toBeNull()
  })
})

describe('fetchPublishedCatalogSessionSlugs', () => {
  it('queries published templates anonymously and returns their slugs', async () => {
    const fetchImpl = fetchReturning(
      jsonResponse({ data: { catalog_session_templates: [{ slug: 'dos-30' }] } }),
    )

    await expect(
      fetchPublishedCatalogSessionSlugs({ env: ENV, fetchImpl, logger: silentLogger }),
    ).resolves.toEqual(['dos-30'])

    const [url, init] = fetchImpl.mock.calls[0]
    expect(url).toBe('https://abc.graphql.eu-central-1.nhost.run/v1')
    expect(init?.headers).not.toHaveProperty('x-hasura-admin-secret')
    expect(String(init?.body)).toContain('is_published: { _eq: true }')
  })

  it('retries without the where clause while is_published is not exposed to role public', async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({
          errors: [
            {
              message:
                "field 'is_published' not found in type: 'catalog_session_templates_bool_exp'",
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ data: { catalog_session_templates: [{ slug: 'dos-30' }] } }),
      )

    await expect(
      fetchPublishedCatalogSessionSlugs({ env: ENV, fetchImpl, logger: silentLogger }),
    ).resolves.toEqual(['dos-30'])
    expect(fetchImpl).toHaveBeenCalledTimes(2)
    expect(String(fetchImpl.mock.calls[1][1]?.body)).not.toContain('is_published')
  })

  it.each([
    ['network error', new Error('getaddrinfo ENOTFOUND')],
    ['GraphQL errors', jsonResponse({ errors: [{ message: 'field not found' }] })],
    ['HTTP error', jsonResponse({}, 503)],
  ])('returns null on %s', async (_label, response) => {
    await expect(
      fetchPublishedCatalogSessionSlugs({
        env: ENV,
        fetchImpl: fetchReturning(response),
        logger: silentLogger,
      }),
    ).resolves.toBeNull()
  })

  it('returns null without calling fetch when the subdomain is missing', async () => {
    const fetchImpl = fetchReturning(jsonResponse({}))
    await expect(
      fetchPublishedCatalogSessionSlugs({ env: {}, fetchImpl, logger: silentLogger }),
    ).resolves.toBeNull()
    expect(fetchImpl).not.toHaveBeenCalled()
  })
})

describe('fetchCatalogSessionPrerenderPaths', () => {
  it('lists /modeles-seance paths for fallback + published slugs', async () => {
    const fetchImpl = fetchReturning(
      jsonResponse({
        data: {
          catalog_session_templates: [{ slug: 'full-body-debutant-30' }, { slug: 'dos-30' }],
        },
      }),
    )

    await expect(
      fetchCatalogSessionPrerenderPaths({
        env: ENV,
        fetchImpl,
        logger: silentLogger,
        fallback: ['full-body-debutant-30'],
      }),
    ).resolves.toEqual(['/modeles-seance/full-body-debutant-30', '/modeles-seance/dos-30'])
  })

  it('keeps the build working with the static paths when the backend is unreachable', async () => {
    await expect(
      fetchCatalogSessionPrerenderPaths({
        env: ENV,
        fetchImpl: fetchReturning(new Error('offline')),
        logger: silentLogger,
      }),
    ).resolves.toEqual(CATALOG_SESSION_SLUGS.map((slug) => `/modeles-seance/${slug}`))
  })
})
