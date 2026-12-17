import { Link } from '@tanstack/react-router'
import { Trash2 } from 'lucide-react'

import { UserAvatar } from '@/components/profile/UserAvatar'
import { Button } from '@/components/ui/button'
import { FeedPostTile } from '@/components/social/feed/FeedPostTile'
import type { FeedPost } from '@/lib/graphql/operations'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { formatFeedPostAge, isCoachRole, parseFeedPostSnapshot } from '@/lib/social/feed-post'
import { getFeedPhotoUrl } from '@/lib/storage/upload-feed-photo'

type FeedPostCardProps = {
  post: FeedPost
  isMine: boolean
  onDelete?: () => void
  isDeleting?: boolean
}

/** Publication du fil : auteur (avatar, badges Premium / Coach), tuile séance, légende. */
export function FeedPostCard({ post, isMine, onDelete, isDeleting = false }: FeedPostCardProps) {
  const { nhost } = useAuth()
  const authorName = isMine ? 'Vous' : (post.author?.display_name ?? 'Ami')
  const avatar = (
    <UserAvatar
      displayName={post.author?.display_name ?? 'Ami'}
      avatarUrl={post.author?.avatar_url}
      isPremium={post.author?.is_premium ?? false}
      size="md"
    />
  )

  return (
    <article className="space-y-2.5" data-testid="feed-post">
      <header className="flex items-center gap-3">
        {isMine ? (
          avatar
        ) : (
          <Link
            to="/app/friends/$friendId"
            params={{ friendId: post.user_id }}
            aria-label={`Voir le profil de ${authorName}`}
            className="rounded-full"
          >
            {avatar}
          </Link>
        )}
        <div className="min-w-0 flex-1">
          <p className="m-0 flex items-center gap-2 font-display font-bold">
            <span className="truncate">{authorName}</span>
            {isCoachRole(post.author?.role) ? (
              <span
                className="shrink-0 rounded-full bg-surface2 px-2 py-0.5 text-[11px] font-semibold text-brand-accent"
                data-testid="feed-post-coach-badge"
              >
                Coach
              </span>
            ) : null}
          </p>
          <p className="m-0 text-xs text-text2">{formatFeedPostAge(post.created_at)}</p>
        </div>
        {isMine && onDelete ? (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Retirer du fil"
            disabled={isDeleting}
            onClick={onDelete}
          >
            <Trash2 className="size-4" />
          </Button>
        ) : null}
      </header>
      <FeedPostTile
        snapshot={parseFeedPostSnapshot(post.snapshot)}
        format={post.format}
        photoUrl={post.photo_file_id ? getFeedPhotoUrl(nhost, post.photo_file_id) : null}
      />
      {post.caption ? <p className="m-0 px-1 text-sm">{post.caption}</p> : null}
    </article>
  )
}
