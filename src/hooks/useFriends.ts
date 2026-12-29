import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { format, startOfDay, subDays, subWeeks } from 'date-fns'
import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { useEffect, useMemo, useCallback } from 'react'

import {
  COUNT_UNREAD_MOTIVATIONS,
  DELETE_FRIENDSHIP,
  GET_FRIEND_PROFILE,
  GET_FRIEND_PROFILE_SUMMARY,
  INSERT_FRIEND_MOTIVATION,
  INSERT_FRIENDSHIP,
  LIST_ACCEPTED_FRIENDS_ACTIVITY,
  LIST_MY_FRIENDSHIPS,
  LIST_MY_SENT_MOTIVATIONS,
  LIST_MY_SENT_MOTIVATIONS_LEGACY,
  LIST_UNREAD_MOTIVATIONS,
  LIST_UNREAD_MOTIVATIONS_LEGACY,
  LIST_UNSEEN_HEART_REPLIES,
  MARK_MOTIVATION_READ,
  MARK_MOTIVATION_REPLY_SEEN,
  REPLY_FRIEND_MOTIVATION,
  UPDATE_FRIENDSHIP_STATUS,
  type FriendMotivation,
  type Friendship,
  type FriendProfileDetail,
  type FriendBadgesProfile,
} from '@/lib/graphql/operations'
import { graphqlRequestWithLineEquipmentFallback } from '@/lib/graphql/line-equipment-request'
import { graphqlRequest } from '@/lib/graphql/request'
import { summarizeFriendActivity } from '@/lib/social/friend-activity'
import { findFriendProfile } from '@/lib/social/find-friend-profile'
import { buildFriendRecapList, findPendingInvitation, getFriendProfile } from '@/lib/social/friend-utils'
import {
  NUTRITION_STREAK_LOOKBACK_DAYS,
  WORKOUT_STREAK_LOOKBACK_WEEKS,
} from '@/lib/stats/streak-lookback'
import {
  isValidMotivationMessage,
  normalizeMotivationMessage,
  type MotivationPresetKey,
} from '@/lib/social/motivation-presets'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { NhostFunctionError, postNhostFunction } from '@/lib/nhost/function-request'
import { buildHomeMotivationNotifications } from '@/lib/social/motivation-notifications'

const FRIENDS_QUERY_KEY = ['friends']
export const UNREAD_MOTIVATIONS_KEY = ['friend-motivations', 'unread']
const SENT_MOTIVATIONS_KEY = ['friend-motivations', 'sent']

const MOTIVATION_QUERY_OPTIONS = {
  staleTime: 60_000,
  refetchOnMount: false,
  refetchOnReconnect: true,
}

export function invalidateFriendMotivationQueries(queryClient: QueryClient) {
  return queryClient.invalidateQueries({ queryKey: UNREAD_MOTIVATIONS_KEY })
}

export function useRefreshFriendMotivationsOnAppResume() {
  const queryClient = useQueryClient()

  useEffect(() => {
    function refresh() {
      void invalidateFriendMotivationQueries(queryClient)
    }

    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') {
        refresh()
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)

    let removeAppListener: (() => void) | undefined
    if (Capacitor.isNativePlatform()) {
      void App.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          refresh()
        }
      }).then((handle) => {
        removeAppListener = () => {
          void handle.remove()
        }
      })
    }

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      removeAppListener?.()
    }
  }, [queryClient])
}

export function useHomeMotivationNotifications() {
  const incoming = useUnreadMotivations()
  const replies = useUnseenHeartReplies()

  const notifications = useMemo(
    () => buildHomeMotivationNotifications(incoming.data ?? [], replies.data ?? []),
    [incoming.data, replies.data],
  )

  const { refetch: refetchIncoming } = incoming
  const { refetch: refetchReplies } = replies
  const refetch = useCallback(
    () => Promise.all([refetchIncoming(), refetchReplies()]),
    [refetchIncoming, refetchReplies],
  )

  return {
    notifications,
    latest: notifications[0] ?? null,
    isPending: incoming.isPending || replies.isPending,
    isError: incoming.isError || replies.isError,
    refetch,
  }
}

function friendsQueryKey(userId: string | undefined) {
  return [...FRIENDS_QUERY_KEY, userId]
}

export function useFriendProfile(friendId: string) {
  const { nhost, isAuthenticated } = useAuth()
  const now = new Date()
  const mealSince = format(subDays(now, NUTRITION_STREAK_LOOKBACK_DAYS), 'yyyy-MM-dd')
  const workoutSince = subWeeks(startOfDay(now), WORKOUT_STREAK_LOOKBACK_WEEKS).toISOString()

  return useQuery({
    queryKey: [...FRIENDS_QUERY_KEY, 'profile', friendId, mealSince, workoutSince],
    enabled: isAuthenticated && Boolean(friendId),
    queryFn: async () => {
      const data = await graphqlRequestWithLineEquipmentFallback<{
        profiles_by_pk: FriendProfileDetail | null
      }>(nhost, GET_FRIEND_PROFILE, {
        friendId,
        workoutLimit: 5,
        mealSince,
        workoutSince,
      })

      return data.profiles_by_pk
    },
  })
}

export function useFriendProfileSummary(friendId: string | undefined, enabled = true) {
  const { nhost, isAuthenticated } = useAuth()
  const now = new Date()
  const workoutSince = subWeeks(startOfDay(now), WORKOUT_STREAK_LOOKBACK_WEEKS).toISOString()

  return useQuery({
    queryKey: [...FRIENDS_QUERY_KEY, 'profile-summary', friendId, workoutSince],
    enabled: enabled && isAuthenticated && Boolean(friendId),
    queryFn: async () => {
      const data = await graphqlRequestWithLineEquipmentFallback<{
        profiles_by_pk: FriendBadgesProfile | null
      }>(nhost, GET_FRIEND_PROFILE_SUMMARY, {
        friendId: friendId!,
        workoutLimit: 1,
        workoutSince,
      })

      return data.profiles_by_pk
    },
  })
}

export function useFriendships() {
  const { nhost, isAuthenticated, user } = useAuth()
  const userId = user?.id

  return useQuery({
    queryKey: friendsQueryKey(userId),
    enabled: isAuthenticated && Boolean(userId),
    queryFn: async () => {
      const data = await graphqlRequest<{ friendships: Friendship[] }>(
        nhost,
        LIST_MY_FRIENDSHIPS,
      )
      return data.friendships
    },
  })
}

export function useFriendsActivity() {
  const { nhost, isAuthenticated, user } = useAuth()
  const userId = user?.id
  const now = new Date()
  const mealSince = format(subDays(now, NUTRITION_STREAK_LOOKBACK_DAYS), 'yyyy-MM-dd')
  const workoutSince = subWeeks(startOfDay(now), WORKOUT_STREAK_LOOKBACK_WEEKS).toISOString()

  return useQuery({
    queryKey: [...FRIENDS_QUERY_KEY, 'activity', userId, mealSince, workoutSince],
    enabled: isAuthenticated && Boolean(userId),
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const data = await graphqlRequest<{ friendships: Friendship[] }>(
        nhost,
        LIST_ACCEPTED_FRIENDS_ACTIVITY,
        { mealSince, workoutSince },
      )

      const accepted = data.friendships.filter(
        (friendship) => friendship.status === 'accepted',
      )

      return accepted
        .map((friendship) => {
          const friend = userId ? getFriendProfile(friendship, userId) : null
          if (!friend) {
            return null
          }

          return {
            friendship,
            friend,
            activity: summarizeFriendActivity(friend),
          }
        })
        .filter((item): item is NonNullable<typeof item> => item != null)
    },
  })
}

export function usePendingIncomingFriendRequests() {
  const { user } = useAuth()
  const userId = user?.id ?? ''
  const friendshipsQuery = useFriendships()

  const pending =
    friendshipsQuery.data?.filter(
      (friendship) =>
        friendship.status === 'pending' && friendship.addressee_id === userId,
    ) ?? []

  return {
    pending,
    count: pending.length,
    isLoading: friendshipsQuery.isLoading,
    error: friendshipsQuery.error,
  }
}

export function useSocialNavBadgeCount() {
  const { data: unreadMotivations = 0 } = useUnreadMotivationsCount()
  const { count: pendingFriendRequests } = usePendingIncomingFriendRequests()

  return unreadMotivations + pendingFriendRequests
}

export function useFriendRecap(limit = 5) {
  const { user } = useAuth()
  const userId = user?.id ?? ''
  const friendshipsQuery = useFriendships()
  const activityQuery = useFriendsActivity()
  const unreadQuery = useUnreadMotivations()
  const heartRepliesQuery = useUnseenHeartReplies()

  const acceptedFriendships =
    friendshipsQuery.data?.filter((friendship) => friendship.status === 'accepted') ?? []

  const recapItems = buildFriendRecapList(
    acceptedFriendships,
    unreadQuery.data ?? [],
    heartRepliesQuery.data ?? [],
    userId,
    limit,
  )

  const activityByFriendId = new Map(
    (activityQuery.data ?? []).map((item) => [item.friend.id, item.activity]),
  )

  return {
    items: recapItems.map((item) => ({
      ...item,
      activity: activityByFriendId.get(item.friend.id) ?? {
        friendId: item.friend.id,
        workoutStreak: 0,
        nutritionStreak: 0,
      },
    })),
    isLoading:
      friendshipsQuery.isLoading ||
      activityQuery.isLoading ||
      unreadQuery.isLoading ||
      heartRepliesQuery.isLoading,
    error:
      friendshipsQuery.error ??
      activityQuery.error ??
      unreadQuery.error ??
      heartRepliesQuery.error,
  }
}

export function useUnreadMotivationsCount() {
  const { nhost, isAuthenticated, user } = useAuth()
  const userId = user?.id

  return useQuery({
    queryKey: [...UNREAD_MOTIVATIONS_KEY, 'count', userId],
    enabled: isAuthenticated && Boolean(userId),
    ...MOTIVATION_QUERY_OPTIONS,
    queryFn: async () => {
      const data = await graphqlRequest<{
        incoming: { aggregate: { count: number } | null }
        heartReplies: { aggregate: { count: number } | null }
      }>(nhost, COUNT_UNREAD_MOTIVATIONS, { userId: userId! })

      return (
        (data.incoming.aggregate?.count ?? 0) + (data.heartReplies.aggregate?.count ?? 0)
      )
    },
  })
}

export function useUnreadMotivations(options?: { enabled?: boolean }) {
  const { nhost, isAuthenticated, user } = useAuth()
  const userId = user?.id

  return useQuery({
    queryKey: [...UNREAD_MOTIVATIONS_KEY, userId],
    enabled: isAuthenticated && Boolean(userId) && (options?.enabled ?? true),
    ...MOTIVATION_QUERY_OPTIONS,
    queryFn: async () => {
      try {
        const data = await graphqlRequest<{ friend_motivations: FriendMotivation[] }>(
          nhost,
          LIST_UNREAD_MOTIVATIONS,
          { userId: userId! },
        )
        return data.friend_motivations
      } catch (error) {
        if (!isUnreadMotivationsSchemaError(error)) {
          throw error
        }

        const data = await graphqlRequest<{ friend_motivations: FriendMotivation[] }>(
          nhost,
          LIST_UNREAD_MOTIVATIONS_LEGACY,
          { userId: userId! },
        )
        return data.friend_motivations
      }
    },
  })
}

export function useUnseenHeartReplies() {
  const { nhost, isAuthenticated, user } = useAuth()
  const userId = user?.id

  return useQuery({
    queryKey: [...UNREAD_MOTIVATIONS_KEY, 'heart-replies', userId],
    enabled: isAuthenticated && Boolean(userId),
    ...MOTIVATION_QUERY_OPTIONS,
    queryFn: async () => {
      try {
        const data = await graphqlRequest<{ friend_motivations: FriendMotivation[] }>(
          nhost,
          LIST_UNSEEN_HEART_REPLIES,
          { userId: userId! },
        )
        return data.friend_motivations
      } catch (error) {
        if (isSenderReplySeenSchemaError(error)) {
          return []
        }
        throw error
      }
    },
  })
}

export function useSentMotivations() {
  const { nhost, isAuthenticated, user } = useAuth()
  const userId = user?.id

  return useQuery({
    queryKey: [...SENT_MOTIVATIONS_KEY, userId],
    enabled: isAuthenticated && Boolean(userId),
    staleTime: 30_000,
    queryFn: async () => {
      try {
        const data = await graphqlRequest<{ friend_motivations: FriendMotivation[] }>(
          nhost,
          LIST_MY_SENT_MOTIVATIONS,
          { userId: userId! },
        )
        return data.friend_motivations
      } catch (error) {
        if (!isSenderReplySeenSchemaError(error)) {
          throw error
        }

        const data = await graphqlRequest<{ friend_motivations: FriendMotivation[] }>(
          nhost,
          LIST_MY_SENT_MOTIVATIONS_LEGACY,
          { userId: userId! },
        )

        return data.friend_motivations.map((motivation) => ({
          ...motivation,
          sender_reply_seen_at: motivation.sender_reply_seen_at ?? null,
        }))
      }
    },
  })
}

function isSenderReplySeenSchemaError(error: unknown): boolean {
  const message = error instanceof Error ? error.message.toLowerCase() : ''
  return message.includes('sender_reply_seen_at')
}

function isUnreadMotivationsSchemaError(error: unknown): boolean {
  const message = error instanceof Error ? error.message.toLowerCase() : ''
  return (
    message.includes('is_premium') ||
    message.includes("field 'sender'") ||
    message.includes('field "sender"') ||
    message.includes('sender_reply_seen_at')
  )
}

async function invalidateSocialQueries(queryClient: ReturnType<typeof useQueryClient>) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: FRIENDS_QUERY_KEY }),
    queryClient.invalidateQueries({ queryKey: UNREAD_MOTIVATIONS_KEY }),
    queryClient.invalidateQueries({ queryKey: SENT_MOTIVATIONS_KEY }),
    queryClient.invalidateQueries({ queryKey: ['nutrition-day'] }),
    queryClient.invalidateQueries({ queryKey: ['nutrition-hints'] }),
    queryClient.invalidateQueries({ queryKey: ['nutrition-log-history'] }),
    queryClient.invalidateQueries({ queryKey: ['meal-log-foods'] }),
  ])
}

export type FriendInviteEmailResult = { sent: true } | { sent: false; reason: string | null }

/**
 * Envoie l'email d'une demande déjà enregistrée. Un échec n'annule pas la demande : elle
 * reste visible dans l'app du destinataire, `reason` ne porte que les limites d'envoi.
 */
async function sendFriendInviteEmail(
  accessToken: string | null | undefined,
  friendshipId: string,
): Promise<FriendInviteEmailResult> {
  if (!accessToken) return { sent: false, reason: null }
  try {
    await postNhostFunction<{ ok: true }>(accessToken, 'friend-invite', { friendshipId })
    return { sent: true }
  } catch (error) {
    const limited = error instanceof NhostFunctionError && error.status === 429
    return { sent: false, reason: limited ? error.message : null }
  }
}

export function useResendFriendInvite() {
  const { nhost } = useAuth()

  return useMutation({
    mutationFn: (friendshipId: string) =>
      sendFriendInviteEmail(nhost.getUserSession()?.accessToken, friendshipId),
  })
}

export function useInviteFriend() {
  const { nhost, user } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({
      email,
      friendCode,
    }: {
      email?: string
      friendCode?: string
    }): Promise<{ email: FriendInviteEmailResult | null }> => {
      const normalizedEmail = email?.trim().toLowerCase()
      const normalizedCode = friendCode?.trim().toUpperCase()

      if (normalizedCode) {
        const target = await findFriendProfile(nhost, { code: normalizedCode })
        if (!target) {
          throw new Error('Code ami introuvable.')
        }
        if (target.id === user?.id) {
          throw new Error('Vous ne pouvez pas vous ajouter vous-même.')
        }

        await graphqlRequest<{ insert_friendships_one: Friendship }>(
          nhost,
          INSERT_FRIENDSHIP,
          {
            object: {
              addressee_id: target.id,
              status: 'pending',
            },
          },
        )
        return { email: null }
      }

      if (!normalizedEmail) {
        throw new Error('Saisissez un email ou un code ami.')
      }

      const target = await findFriendProfile(nhost, { email: normalizedEmail })
      if (target?.id === user?.id) {
        throw new Error('Vous ne pouvez pas vous ajouter vous-même.')
      }

      // Déjà invité : la base refuse un doublon, on relance seulement l'email.
      const existing = findPendingInvitation(
        queryClient.getQueryData<Friendship[]>(friendsQueryKey(user?.id)) ?? [],
        { requesterId: user?.id, email: normalizedEmail, addresseeId: target?.id },
      )
      let friendshipId = existing?.id
      if (!friendshipId) {
        const data = await graphqlRequest<{ insert_friendships_one: Friendship }>(
          nhost,
          INSERT_FRIENDSHIP,
          {
            object: target
              ? { addressee_id: target.id, status: 'pending' }
              : { invited_email: normalizedEmail, status: 'pending' },
          },
        )
        friendshipId = data.insert_friendships_one.id
      }

      return {
        email: await sendFriendInviteEmail(nhost.getUserSession()?.accessToken, friendshipId),
      }
    },
    onSuccess: async () => {
      await invalidateSocialQueries(queryClient)
    },
  })
}

export function useRespondFriendRequest() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({
      friendshipId,
      accept,
    }: {
      friendshipId: string
      accept: boolean
    }) => {
      const data = await graphqlRequest<{
        update_friendships_by_pk: { id: string; status: string } | null
      }>(nhost, UPDATE_FRIENDSHIP_STATUS, {
        id: friendshipId,
        status: accept ? 'accepted' : 'declined',
      })
      return data.update_friendships_by_pk
    },
    onSuccess: async () => {
      await invalidateSocialQueries(queryClient)
    },
  })
}

export function useRemoveFriend() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (friendshipId: string) => {
      const data = await graphqlRequest<{
        delete_friendships_by_pk: { id: string } | null
      }>(nhost, DELETE_FRIENDSHIP, { id: friendshipId })
      return data.delete_friendships_by_pk
    },
    onSuccess: async () => {
      await invalidateSocialQueries(queryClient)
    },
  })
}

export function useSendMotivation() {
  const { nhost, user } = useAuth()
  const queryClient = useQueryClient()
  const userId = user?.id

  return useMutation({
    mutationFn: async ({
      recipientId,
      emoji,
      message,
      presetKey,
    }: {
      recipientId: string
      emoji: string
      message: string
      presetKey: MotivationPresetKey
    }) => {
      const normalizedMessage = normalizeMotivationMessage(message)
      if (!isValidMotivationMessage(normalizedMessage)) {
        throw new Error('Ajoutez un court message de motivation.')
      }

      const data = await graphqlRequest<{
        insert_friend_motivations_one: FriendMotivation
      }>(nhost, INSERT_FRIEND_MOTIVATION, {
        object: {
          recipient_id: recipientId,
          emoji,
          message: normalizedMessage,
          preset_key: presetKey,
        },
      })
      return data.insert_friend_motivations_one
    },
    onMutate: async ({ recipientId, emoji, message, presetKey }) => {
      if (!userId) {
        return
      }

      await queryClient.cancelQueries({ queryKey: [...SENT_MOTIVATIONS_KEY, userId] })
      const previous = queryClient.getQueryData<FriendMotivation[]>([
        ...SENT_MOTIVATIONS_KEY,
        userId,
      ])

      const optimistic: FriendMotivation = {
        id: `optimistic-${Date.now()}`,
        sender_id: userId,
        recipient_id: recipientId,
        emoji,
        message: normalizeMotivationMessage(message),
        preset_key: presetKey,
        read_at: null,
        hearted_at: null,
        reply_message: null,
        sender_reply_seen_at: null,
        created_at: new Date().toISOString(),
      }

      queryClient.setQueryData<FriendMotivation[]>(
        [...SENT_MOTIVATIONS_KEY, userId],
        [optimistic, ...(previous ?? [])],
      )

      return { previous }
    },
    onError: (_error, _variables, context) => {
      if (userId && context?.previous) {
        queryClient.setQueryData([...SENT_MOTIVATIONS_KEY, userId], context.previous)
      }
    },
    onSuccess: async () => {
      await invalidateSocialQueries(queryClient)
    },
  })
}

export function useMarkMotivationRead() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (motivationId: string) => {
      const data = await graphqlRequest<{
        update_friend_motivations_by_pk: { id: string } | null
      }>(nhost, MARK_MOTIVATION_READ, {
        id: motivationId,
        readAt: new Date().toISOString(),
      })
      return data.update_friend_motivations_by_pk
    },
    onSuccess: async () => {
      await invalidateSocialQueries(queryClient)
    },
  })
}

export function useMarkMotivationReplySeen() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (motivationId: string) => {
      const data = await graphqlRequest<{
        update_friend_motivations_by_pk: { id: string } | null
      }>(nhost, MARK_MOTIVATION_REPLY_SEEN, {
        id: motivationId,
        seenAt: new Date().toISOString(),
      })
      return data.update_friend_motivations_by_pk
    },
    onSuccess: async () => {
      await invalidateSocialQueries(queryClient)
    },
  })
}

export function useReplyMotivation() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({
      motivationId,
      replyMessage,
    }: {
      motivationId: string
      replyMessage?: string
    }) => {
      const now = new Date().toISOString()
      const normalizedReply = replyMessage
        ? normalizeMotivationMessage(replyMessage)
        : null

      if (normalizedReply && !isValidMotivationMessage(normalizedReply)) {
        throw new Error('Message de réponse trop long.')
      }

      const data = await graphqlRequest<{
        update_friend_motivations_by_pk: { id: string } | null
      }>(nhost, REPLY_FRIEND_MOTIVATION, {
        id: motivationId,
        readAt: now,
        heartedAt: now,
        replyMessage: normalizedReply,
      })
      return data.update_friend_motivations_by_pk
    },
    onSuccess: async () => {
      await invalidateSocialQueries(queryClient)
    },
  })
}
