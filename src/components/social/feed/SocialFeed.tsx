import { FeedPostCard } from '@/components/social/feed/FeedPostCard'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import { useDeleteFeedPost, useFeedPosts } from '@/hooks/useFeed'
import { useAuth } from '@/lib/nhost/AuthProvider'

/** Fil : séances publiées par moi et mes amis, de la plus récente à la plus ancienne. */
export function SocialFeed() {
  const { user } = useAuth()
  const feed = useFeedPosts()
  const deletePost = useDeleteFeedPost()
  const posts = feed.data ?? []

  if (feed.isLoading) {
    return <p className="text-sm text-text2">Chargement du fil...</p>
  }

  if (feed.isError) {
    return <FeedbackMessage variant="error">Impossible de charger le fil.</FeedbackMessage>
  }

  if (posts.length === 0) {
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
      {deletePost.isError ? (
        <FeedbackMessage variant="error">Impossible de retirer la publication.</FeedbackMessage>
      ) : null}
      {posts.map((post) => (
        <FeedPostCard
          key={post.id}
          post={post}
          isMine={post.user_id === user?.id}
          isDeleting={deletePost.isPending}
          onDelete={() => deletePost.mutate(post.id)}
        />
      ))}
    </div>
  )
}
