import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/graphql/request', () => ({ graphqlRequest: vi.fn() }))

import {
  FIND_FRIEND_PROFILE,
  SEARCH_PROFILE_BY_FRIEND_CODE,
} from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { findFriendProfile } from '@/lib/social/find-friend-profile'

const request = vi.mocked(graphqlRequest)
const nhost = {} as never

beforeEach(() => {
  request.mockReset()
})

describe('findFriendProfile', () => {
  it('cherche par code ami normalisé via la fonction dédiée', async () => {
    request.mockResolvedValueOnce({
      find_friend_profile: { value: { id: 'u2', display_name: 'Léa', friend_code: 'RCOACH-ABC123' } },
    })
    const found = await findFriendProfile(nhost, { code: ' rcoach-abc123 ' })
    expect(request).toHaveBeenCalledWith(nhost, FIND_FRIEND_PROFILE, {
      code: 'RCOACH-ABC123',
      email: null,
    })
    expect(found).toMatchObject({ id: 'u2', display_name: 'Léa' })
  })

  it('renvoie null quand aucun profil ne correspond', async () => {
    request.mockResolvedValueOnce({ find_friend_profile: { value: {} } })
    expect(await findFriendProfile(nhost, { email: 'Inconnu@Exemple.fr' })).toBeNull()
    expect(request.mock.calls[0]?.[2]).toEqual({ code: null, email: 'inconnu@exemple.fr' })
  })

  it('accepte aussi une réponse sous forme de liste', async () => {
    request.mockResolvedValueOnce({ find_friend_profile: [{ value: { id: 'u3', display_name: 'Max' } }] })
    expect(await findFriendProfile(nhost, { code: 'RCOACH-XYZ999' })).toMatchObject({ id: 'u3' })
  })

  it('se replie sur l’ancienne requête si la fonction n’est pas encore déployée', async () => {
    request
      .mockRejectedValueOnce(new Error("field 'find_friend_profile' not found in type: 'mutation_root'"))
      .mockResolvedValueOnce({ profiles: [{ id: 'u4', display_name: 'Zoé' }] })
    expect(await findFriendProfile(nhost, { code: 'RCOACH-AAA111' })).toMatchObject({ id: 'u4' })
    expect(request.mock.calls[1]?.[1]).toBe(SEARCH_PROFILE_BY_FRIEND_CODE)
  })

  it('propage les autres erreurs (limite de recherches atteinte)', async () => {
    request.mockRejectedValueOnce(new Error('Trop de recherches d’amis. Réessayez dans une heure.'))
    await expect(findFriendProfile(nhost, { code: 'RCOACH-AAA111' })).rejects.toThrow(
      'Trop de recherches',
    )
  })

  it('ne lance aucune requête sans critère', async () => {
    expect(await findFriendProfile(nhost, { code: '  ', email: '' })).toBeNull()
    expect(request).not.toHaveBeenCalled()
  })

  it('accepte la réponse réduite à l’identifiant pour une recherche par email (S2)', async () => {
    request.mockResolvedValueOnce({ find_friend_profile: { value: { id: 'u5' } } })
    expect(await findFriendProfile(nhost, { email: 'zoe@exemple.fr' })).toEqual({
      id: 'u5',
      display_name: '',
      avatar_url: null,
      friend_code: null,
    })
  })
})

describe('migration find_friend_profile', () => {
  it('ne renvoie que l’identifiant pour une recherche par email', async () => {
    const { readFileSync } = await import('node:fs')
    const sql = readFileSync(
      new URL(
        '../../../nhost/migrations/default/1766190100000_find_friend_profile/up.sql',
        import.meta.url,
      ),
      'utf8',
    )
    const emailBranch = sql.slice(sql.indexOf('ELSE'), sql.indexOf('END IF;', sql.indexOf('ELSE')))
    expect(emailBranch).toContain("jsonb_build_object('id', p.id)")
    expect(emailBranch).not.toContain('friend_code')
    expect(emailBranch).not.toContain('avatar_url')
  })
})
