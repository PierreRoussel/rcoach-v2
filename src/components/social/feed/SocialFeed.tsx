import { useMemo } from 'react'

import { CoachPostCard } from '@/components/social/feed/CoachPostCard'
import { FeedPostCard } from '@/components/social/feed/FeedPostCard'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import {
  useCoachPosts,
  useDeleteCoachPost,
  useDeleteFeedPost,
  useFeedPosts,
} from '@/hooks/useFeed'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { mergeFeedItems } from '@/lib/social/feed-post'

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

  if (feed.isLoading || coachPosts.isLoading) {
    return <p className="text-sm text-text2">Chargement du fil...</p>
  }

  if (feed.isError && coachPosts.isError) {
    return <FeedbackMessage variant="error">Impossible de charger le fil.</FeedbackMessage>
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
            onDelete={() => deletePost.mutate(item.post.id)}
          />
        ) : (
          <CoachPostCard
            key={item.id}
            post={item.post}
            isMine={item.post.coach_id === user?.id}
            isDeleting={deleteCoachPost.isPending}
            onDelete={() => deleteCoachPost.mutate(item.post.id)}
          />
        ),
      )}
    </div>
  )
}
