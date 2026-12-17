import { Loader2, Trash2 } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import { Textarea } from '@/components/ui/textarea'
import { useCoachPosts, useDeleteCoachPost, usePublishCoachPost } from '@/hooks/useFeed'
import { useAuth } from '@/lib/nhost/AuthProvider'
import {
  COACH_POST_MAX_LENGTH,
  formatFeedPostAge,
  isValidCoachPostBody,
} from '@/lib/social/feed-post'

const RECENT_POSTS_SHOWN = 3

/** Dashboard coach : publier un message dans le fil de tous ses athlètes actifs. */
export function CoachPostComposer() {
  const { user } = useAuth()
  const posts = useCoachPosts()
  const publish = usePublishCoachPost()
  const deletePost = useDeleteCoachPost()
  const [body, setBody] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  const myPosts = (posts.data ?? [])
    .filter((post) => post.coach_id === user?.id)
    .slice(0, RECENT_POSTS_SHOWN)

  async function handlePublish() {
    setError(null)
    setSent(false)
    try {
      await publish.mutateAsync(body)
      setBody('')
      setSent(true)
    } catch (publishError) {
      setError(
        publishError instanceof Error ? publishError.message : 'Impossible de publier le message.',
      )
    }
  }

  return (
    <Card className="rounded-[20px] border-0" data-testid="coach-post-composer">
      <CardContent className="space-y-3 p-5">
        <div>
          <h2 className="text-base font-bold">Message à vos athlètes</h2>
          <p className="text-sm text-text2">
            Il apparaît dans l’onglet Social de tous vos clients actifs.
          </p>
        </div>
        <Textarea
          value={body}
          maxLength={COACH_POST_MAX_LENGTH}
          rows={3}
          placeholder="Un conseil, un rappel, un encouragement…"
          aria-label="Message à vos athlètes"
          onChange={(event) => {
            setBody(event.target.value)
            setSent(false)
          }}
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-text2">
            {body.length} / {COACH_POST_MAX_LENGTH}
          </span>
          <Button
            type="button"
            variant="tonal"
            className="rounded-full"
            disabled={publish.isPending || !isValidCoachPostBody(body)}
            data-testid="coach-post-submit"
            onClick={() => void handlePublish()}
          >
            {publish.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
            Publier le message
          </Button>
        </div>
        {sent ? <FeedbackMessage variant="success">Message publié.</FeedbackMessage> : null}
        {error ? <FeedbackMessage variant="error">{error}</FeedbackMessage> : null}

        {myPosts.length > 0 ? (
          <ul className="m-0 list-none space-y-2 p-0" data-testid="coach-post-recent">
            {myPosts.map((post) => (
              <li key={post.id} className="flex items-start gap-2 rounded-xl bg-surface2 p-3">
                <div className="min-w-0 flex-1">
                  <p className="m-0 whitespace-pre-line text-sm">{post.body}</p>
                  <p className="m-0 mt-1 text-xs text-text2">{formatFeedPostAge(post.created_at)}</p>
                </div>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label="Supprimer le message"
                  disabled={deletePost.isPending}
                  onClick={() => deletePost.mutate(post.id)}
                >
                  <Trash2 className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </CardContent>
    </Card>
  )
}
