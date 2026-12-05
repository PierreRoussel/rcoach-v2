import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { createAgentPat, revokeAgentPat } from '@/lib/agent/gateway-client'
import { graphqlRequest } from '@/lib/graphql/request'
import {
  LIST_MY_AGENT_ACCESS_TOKENS,
  type AgentAccessTokenRow,
} from '@/lib/graphql/operations'
import { useAuth } from '@/lib/nhost/AuthProvider'

export function useMyAgentAccessTokens() {
  const { nhost, user, isAuthenticated } = useAuth()
  const userId = user?.id

  return useQuery({
    queryKey: ['agent-access-tokens', userId],
    enabled: isAuthenticated && Boolean(userId),
    queryFn: async () => {
      const data = await graphqlRequest<{
        agent_access_tokens: AgentAccessTokenRow[]
      }>(nhost, LIST_MY_AGENT_ACCESS_TOKENS, { userId })
      return data.agent_access_tokens
    },
  })
}

function requireAccessToken(sessionAccessToken: string | undefined | null) {
  if (!sessionAccessToken) {
    throw new Error('Session invalide.')
  }
  return sessionAccessToken
}

export function useCreateAgentPat() {
  const { session } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: { label?: string; scopes: string[] }) => {
      const accessToken = requireAccessToken(session?.accessToken)
      return createAgentPat(accessToken, input)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['agent-access-tokens'] })
    },
  })
}

export function useRevokeAgentPat() {
  const { session } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (tokenId: string) => {
      const accessToken = requireAccessToken(session?.accessToken)
      return revokeAgentPat(accessToken, tokenId)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['agent-access-tokens'] })
    },
  })
}
