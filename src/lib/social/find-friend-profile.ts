import type { NhostClient } from '@nhost/nhost-js'

import {
  FIND_FRIEND_PROFILE,
  SEARCH_PROFILE_BY_EMAIL,
  SEARCH_PROFILE_BY_FRIEND_CODE,
} from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { isGraphqlMissingFieldError } from '@/lib/graphql/schema-errors'

export type FriendProfileMatch = {
  id: string
  display_name: string
  avatar_url?: string | null
  friend_code?: string | null
}

type JsonbResult = { value: unknown } | Array<{ value: unknown }> | null

function parseMatch(result: JsonbResult): FriendProfileMatch | null {
  const row = Array.isArray(result) ? result[0] : result
  const value = row?.value
  if (!value || typeof value !== 'object') return null
  const candidate = value as Partial<FriendProfileMatch>
  if (typeof candidate.id !== 'string' || !candidate.id) return null
  return {
    id: candidate.id,
    display_name: typeof candidate.display_name === 'string' ? candidate.display_name : '',
    avatar_url: candidate.avatar_url ?? null,
    friend_code: candidate.friend_code ?? null,
  }
}

/**
 * Trouve un profil par code ami ou email exact. Les profils ne sont plus listables
 * (audit sécurité H1) : la recherche passe par la fonction `find_friend_profile`.
 * Repli sur l'ancienne requête tant que la fonction n'est pas déployée.
 */
export async function findFriendProfile(
  nhost: NhostClient,
  input: { code?: string; email?: string },
): Promise<FriendProfileMatch | null> {
  const code = input.code?.trim().toUpperCase() || null
  const email = code ? null : input.email?.trim().toLowerCase() || null
  if (!code && !email) return null

  try {
    const data = await graphqlRequest<{ find_friend_profile: JsonbResult }>(
      nhost,
      FIND_FRIEND_PROFILE,
      { code, email },
    )
    return parseMatch(data.find_friend_profile)
  } catch (error) {
    if (!isGraphqlMissingFieldError(error, 'find_friend_profile')) {
      throw error
    }
  }

  const legacy = await graphqlRequest<{ profiles: FriendProfileMatch[] }>(
    nhost,
    code ? SEARCH_PROFILE_BY_FRIEND_CODE : SEARCH_PROFILE_BY_EMAIL,
    code ? { code } : { email },
  )
  return legacy.profiles[0] ?? null
}
