import { describe, expect, it } from 'vitest'

import { filterClientsByQuery } from './client-invitations'

const clients = [
  { id: '1', invited_email: 'lea.martin@exemple.fr', athlete: { display_name: 'Léa Martin' } },
  { id: '2', invited_email: 'tom@exemple.fr', athlete: null },
]

describe('filterClientsByQuery', () => {
  it('ignore casse et accents sur le nom', () => {
    expect(filterClientsByQuery(clients, 'LEA').map((c) => c.id)).toEqual(['1'])
  })

  it('cherche aussi dans l’email des invitations sans compte', () => {
    expect(filterClientsByQuery(clients, 'tom@').map((c) => c.id)).toEqual(['2'])
  })

  it('rend toute la liste sans recherche', () => {
    expect(filterClientsByQuery(clients, '  ')).toHaveLength(2)
  })
})
