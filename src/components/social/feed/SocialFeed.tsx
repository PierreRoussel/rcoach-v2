import { useMemo } from 'react'

import { CoachPostCard } from '@/components/social/feed/CoachPostCard'
import { FeedPostCard } from '@/components/social/feed/FeedPostCard'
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
import { mergeFeedItems } from '@/lib/social/feed-post'
import { requestConfirm } from '@/lib/ui/confirm-store'

/** Fil : séances publiées (moi et mes amis) et messages de mon coach, du plus récent au plus ancien. */
export function SocialFeed() {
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
    return (
      <div className="rounded-3xl bg-surface p-6 text-center" data-testid="feed-empty">
        <p className="m-0 font-display text-lg font-bold">Votre fil est vide</p>
        <p className="m-0 mt-1 text-sm text-text2">
          Terminez une séance puis choisissez « Publier dans mon fil » : vos amis la verront ici,
          et vous verrez les leurs.
        </p>
      </div>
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
