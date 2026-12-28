import { Loader2, Trash2 } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import { Textarea } from '@/components/ui/textarea'
import { useCoachClients } from '@/hooks/useCoach'
import { useCoachPosts, useDeleteCoachPost, usePublishCoachPost } from '@/hooks/useFeed'
import { countLabel } from '@/lib/i18n/plural'
import { useAuth } from '@/lib/nhost/AuthProvider'
import {
  COACH_POST_MAX_LENGTH,
  formatFeedPostAge,
  isValidCoachPostBody,
} from '@/lib/social/feed-post'
import { requestConfirm } from '@/lib/ui/confirm-store'
import { describeActionError } from '@/lib/ui/query-error'

const RECENT_POSTS_SHOWN = 3

const PUBLISH_SHORTCUT_LABEL =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
    ? '⌘ + Entrée pour publier'
    : 'Ctrl + Entrée pour publier'

/** Fil d'actualité coach : publier un message dans le fil de tous ses athlètes actifs. */
export function CoachPostComposer() {
  const { user } = useAuth()
  const posts = useCoachPosts()
  const publish = usePublishCoachPost()
  const deletePost = useDeleteCoachPost()
  const { data: clients } = useCoachClients()
  const activeClientCount = (clients ?? []).filter((client) => client.status === 'active').length
  const [body, setBody] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  const myPosts = (posts.data ?? [])
    .filter((post) => post.coach_id === user?.id)
    .slice(0, RECENT_POSTS_SHOWN)

  const canPublish = !publish.isPending && isValidCoachPostBody(body)

  async function handleDelete(postId: string) {
    const confirmed = await requestConfirm({
      title: 'Retirer ce message ?',
      description:
        activeClientCount > 0
          ? `Il disparaîtra du fil de vos ${countLabel(activeClientCount, 'client actif', 'clients actifs')}.`
          : 'Il disparaîtra du fil de vos athlètes.',
      confirmLabel: 'Retirer',
      cancelLabel: 'Garder',
      destructive: true,
    })
    if (confirmed) deletePost.mutate(postId)
  }

  async function handlePublish() {
    if (!canPublish) return
    setError(null)
    setSent(false)
    try {
      await publish.mutateAsync(body)
      setBody('')
      setSent(true)
    } catch (publishError) {
      setError(
        describeActionError(publishError, 'Impossible de publier le message.'),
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
          onKeyDown={(event) => {
            if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
              event.preventDefault()
              void handlePublish()
            }
          }}
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs tabular-nums text-text2">
            {body.length} / {COACH_POST_MAX_LENGTH}
            <span className="hidden md:inline"> · {PUBLISH_SHORTCUT_LABEL}</span>
          </span>
          <Button
            type="button"
            variant="tonal"
            className="rounded-full"
            disabled={!canPublish}
            data-testid="coach-post-submit"
            onClick={() => void handlePublish()}
          >
            {publish.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
            Publier le message
          </Button>
        </div>
        {sent ? (
          <FeedbackMessage variant="success">
            {activeClientCount > 0
              ? `Message publié chez ${countLabel(activeClientCount, 'client actif', 'clients actifs')}.`
              : 'Message publié.'}
          </FeedbackMessage>
        ) : null}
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
                  onClick={() => void handleDelete(post.id)}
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
