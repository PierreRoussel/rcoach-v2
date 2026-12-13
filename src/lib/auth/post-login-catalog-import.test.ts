import { describe, expect, it, vi } from 'vitest'

import { graphqlRequest } from '@/lib/graphql/request'
import { isGraphqlMissingFieldError } from '@/lib/graphql/schema-errors'

import { runPostLoginCatalogImport } from './post-login-catalog-import'

vi.mock('@/lib/graphql/request', () => ({
  graphqlRequest: vi.fn(),
}))

vi.mock('@/lib/graphql/schema-errors', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/graphql/schema-errors')>()
  return {
    ...actual,
    isGraphqlMissingFieldError: vi.fn(),
  }
})

describe('runPostLoginCatalogImport', () => {
  it('returns no_slug when slug absent', async () => {
    const outcome = await runPostLoginCatalogImport({} as never, null)
    expect(outcome.status).toBe('no_slug')
  })

  it('imports via RPC when available', async () => {
    vi.mocked(graphqlRequest).mockResolvedValue({
      import_catalog_template: { template_id: 'tpl-1' },
    })

    const outcome = await runPostLoginCatalogImport({} as never, 'full-body-debutant-45')
    expect(outcome).toEqual({
      status: 'imported',
      templateId: 'tpl-1',
      titleFr: 'Full body débutant · 45 min',
    })
  })

  it('falls back when RPC missing', async () => {
    vi.mocked(graphqlRequest).mockRejectedValue(new Error('missing'))
    vi.mocked(isGraphqlMissingFieldError).mockReturnValue(true)

    const outcome = await runPostLoginCatalogImport({} as never, 'full-body-debutant-45')
    expect(outcome.status).toBe('pending_catalog_rpc')
    if (outcome.status === 'pending_catalog_rpc') {
      expect(outcome.slug).toBe('full-body-debutant-45')
    }
  })
})