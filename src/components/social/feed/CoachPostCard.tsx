import { Trash2 } from 'lucide-react'

import { UserAvatar } from '@/components/profile/UserAvatar'
import { Button } from '@/components/ui/button'
import type { CoachPost } from '@/lib/graphql/operations'
import { formatFeedPostAge } from '@/lib/social/feed-post'

type CoachPostCardProps = {
  post: CoachPost
  isMine: boolean
  onDelete?: () => void
  isDeleting?: boolean
}

/** Message d'un coach à ses athlètes, affiché dans le fil. */
export function CoachPostCard({ post, isMine, onDelete, isDeleting = false }: CoachPostCardProps) {
  const coachName = post.coach?.display_name ?? 'Votre coach'

  return (
    <article className="space-y-2.5" data-testid="coach-post">
      <header className="flex items-center gap-3">
        <UserAvatar
          displayName={coachName}
          avatarUrl={post.coach?.avatar_url}
          isPremium={post.coach?.is_premium ?? false}
          size="md"
        />
        <div className="min-w-0 flex-1">
          <p className="m-0 flex items-center gap-2 font-display font-bold">
            <span className="truncate">{isMine ? 'Vous' : coachName}</span>
            <span className="shrink-0 rounded-full bg-surface2 px-2 py-0.5 text-[11px] font-semibold text-brand-accent">
              Coach
            </span>
          </p>
          <p className="m-0 text-xs text-text2">{formatFeedPostAge(post.created_at)}</p>
        </div>
        {isMine && onDelete ? (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Supprimer le message"
            disabled={isDeleting}
            onClick={onDelete}
          >
            <Trash2 className="size-4" />
          </Button>
        ) : null}
      </header>
      <p className="m-0 whitespace-pre-line rounded-3xl bg-surface p-4 text-[15px] leading-relaxed">
        {post.body}
      </p>
    </article>
  )
}
