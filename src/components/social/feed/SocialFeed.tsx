import { Link } from '@tanstack/react-router'
import { Play, UserPlus } from 'lucide-react'
import { useMemo } from 'react'

import { AthleteEmptyState } from '@/components/app/AthleteEmptyState'

import { CoachPostCard } from '@/components/social/feed/CoachPostCard'
import { FeedPostCard } from '@/components/social/feed/FeedPostCard'
import { Button } from '@/components/ui/button'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import { Skeleton } from '@/components/ui/skeleton'
import { QueryErrorState } from '@/design-system'
import {
  useCoachPosts,
  useDeleteCoachPost,
  useDeleteFeedPost,
  useFeedPosts,
} from '@/hooks/useFeed'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { feedEmptyCopy } from '@/lib/app/athlete-first-run'
import { mergeFeedItems } from '@/lib/social/feed-post'
import { requestConfirm } from '@/lib/ui/confirm-store'

type SocialFeedProps = {
  /** Amis acceptés chargés : sans ami, le fil vide propose d'en inviter un. */
  hasFriends?: boolean
  /** Ouvre l'invitation d'un ami (onglet « Mon cercle »). */
  onInviteFriend?: () => void
}

/** Fil : séances publiées (moi et mes amis) et messages de mon coach, du plus récent au plus ancien. */
export function SocialFeed({ hasFriends = true, onInviteFriend }: SocialFeedProps = {}) {
  const { user } = useAuth()
  const feed = useFeedPosts()
  const coachPosts = useCoachPosts()
  const deletePost = useDeleteFeedPost()
  const deleteCoachPost = useDeleteCoachPost()
  const items = useMemo(
    () => mergeFeedItems(feed.data ?? [], coachPosts.data ?? []),
    [feed.data, coachPosts.data],
  )

  async function confirmDeletePost(postId: string) {
    const confirmed = await requestConfirm({
      title: 'Retirer cette séance du fil ?',
      description: 'Vos amis ne la verront plus. La séance reste dans votre historique.',
      confirmLabel: 'Retirer',
      destructive: true,
    })
    if (confirmed) {
      deletePost.mutate(postId)
    }
  }

  async function confirmDeleteCoachPost(postId: string) {
    const confirmed = await requestConfirm({
      title: 'Supprimer ce message ?',
      description: 'Il disparaîtra du fil de vos athlètes. Cette action est définitive.',
      confirmLabel: 'Supprimer',
      destructive: true,
    })
    if (confirmed) {
      deleteCoachPost.mutate(postId)
    }
  }

  if (feed.isLoading || coachPosts.isLoading) {
    return (
      <div className="space-y-6" aria-busy="true" data-testid="feed-loading">
        <span className="sr-only">Chargement du fil</span>
        {[0, 1].map((index) => (
          <div key={index} className="space-y-3">
            <div className="flex items-center gap-3">
              <Skeleton className="size-10 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3.5 w-32" />
                <Skeleton className="h-3 w-20" />
              </div>
            </div>
            <Skeleton className="h-48 rounded-3xl" />
          </div>
        ))}
      </div>
    )
  }

  if (feed.isError && coachPosts.isError) {
    return (
      <QueryErrorState
        error={feed.error}
        fallbackMessage="Impossible de charger le fil."
        onRetry={() => {
          void feed.refetch()
          void coachPosts.refetch()
        }}
      />
    )
  }

  if (items.length === 0) {
    const copy = feedEmptyCopy(hasFriends || !onInviteFriend)
    return (
      <AthleteEmptyState
        variant="card"
        title={copy.title}
        help={{ slug: 'social-partage', label: 'amis et partage' }}
        testId="feed-empty"
        actions={
          copy.action === 'invite' ? (
            <Button type="button" variant="pill" onClick={onInviteFriend}>
              <UserPlus className="size-5" aria-hidden />
              Inviter un ami
            </Button>
          ) : (
            <Button variant="soft" asChild>
              <Link to="/app/workout/active">
                <Play className="size-4" aria-hidden />
                Démarrer une séance
              </Link>
            </Button>
          )
        }
      >
        {copy.body}
      </AthleteEmptyState>
    )
  }

  return (
    <div className="space-y-6" data-testid="feed-list">
      {deletePost.isError || deleteCoachPost.isError ? (
        <FeedbackMessage variant="error">Impossible de retirer la publication.</FeedbackMessage>
      ) : null}
      {items.map((item) =>
        item.kind === 'workout' ? (
          <FeedPostCard
            key={item.id}
            post={item.post}
            isMine={item.post.user_id === user?.id}
            isDeleting={deletePost.isPending}
            onDelete={() => void confirmDeletePost(item.post.id)}
          />
        ) : (
          <CoachPostCard
            key={item.id}
            post={item.post}
            isMine={item.post.coach_id === user?.id}
            isDeleting={deleteCoachPost.isPending}
            onDelete={() => void confirmDeleteCoachPost(item.post.id)}
          />
        ),
      )}
    </div>
  )
}
