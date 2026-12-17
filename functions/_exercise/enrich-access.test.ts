import { describe, expect, it } from 'vitest'

import { decideEnrichAccess } from './enrich-access.ts'

describe('decideEnrichAccess', () => {
  it('l’auteur enrichit son propre exercice', () => {
    expect(decideEnrichAccess({ created_by: 'u1' }, 'u1', false)).toEqual({ ok: true })
  })

  it('un autre compte ne peut pas enrichir ni dégrader un exercice', () => {
    expect(decideEnrichAccess({ created_by: 'u1' }, 'u2', false)).toMatchObject({ status: 403 })
    expect(decideEnrichAccess({ created_by: null }, 'u2', false)).toMatchObject({ status: 403 })
  })

  it('un administrateur peut enrichir le catalogue', () => {
    expect(decideEnrichAccess({ created_by: null }, 'admin', true)).toEqual({ ok: true })
  })

  it('exercice introuvable : 404', () => {
    expect(decideEnrichAccess(null, 'u1', false)).toMatchObject({ status: 404 })
  })
})
