import { Link } from '@tanstack/react-router'
import { Heart, Pin, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { useAddRoadmapComment, useRemoveRoadmapComment, useRoadmapComments } from '@/hooks/useRoadmap'
import { useAuth } from '@/lib/nhost/AuthProvider'
import {
  COMMENT_MAX_LENGTH,
  ROADMAP_COLUMNS,
  canVote,
  categoryLabel,
  formatRelativeDate,
  statusLabel,
  type RoadmapItem,
} from '@/lib/roadmap/roadmap'
import { cn } from '@/lib/utils'

type RoadmapDetailSheetProps = {
  item: RoadmapItem | undefined
  votes: number
  liked: boolean
  isAdmin: boolean
  loginSearch: { returnTo?: string }
  onToggleVote: (slug: string, liked: boolean) => void
  onClose: () => void
}

const STATUS_TONE: Record<RoadmapItem['status'], string> = {
  idea: 'bg-prot/15 text-prot',
  soon: 'bg-cta/20 text-brand-accent',
  in_progress: 'bg-flame-bg text-flame',
  shipped: 'bg-sage/15 text-sage',
}

export function RoadmapDetailSheet({
  item,
  votes,
  liked,
  isAdmin,
  loginSearch,
  onToggleVote,
  onClose,
}: RoadmapDetailSheetProps) {
  return (
    <Sheet open={Boolean(item)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="right"
        className="w-full gap-0 overflow-y-auto p-0 sm:max-w-[520px]"
        data-testid="roadmap-detail"
      >
        {item ? (
          <RoadmapDetailBody
            item={item}
            votes={votes}
            liked={liked}
            isAdmin={isAdmin}
            loginSearch={loginSearch}
            onToggleVote={onToggleVote}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  )
}

function RoadmapDetailBody({
  item,
  votes,
  liked,
  isAdmin,
  loginSearch,
  onToggleVote,
}: Omit<RoadmapDetailSheetProps, 'item' | 'onClose'> & { item: RoadmapItem }) {
  const { isAuthenticated } = useAuth()
  const voteAllowed = canVote(item.status)
  const statusIndex = ROADMAP_COLUMNS.findIndex((column) => column.status === item.status)

  return (
    <div className="flex flex-col gap-5 px-6 py-7 sm:px-8">
      <p className="text-sm text-text3">Roadmap / {statusLabel(item.status)}</p>
      <div>
        <SheetTitle className="text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">
          {item.title}
        </SheetTitle>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span className={cn('rounded-full px-3 py-1 font-bold', STATUS_TONE[item.status])}>
            {statusLabel(item.status)}
          </span>
          <span className="text-text2">
            {[item.version ? `Version ${item.version}` : item.period, categoryLabel(item.category)]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </div>
      </div>

      <SheetDescription asChild>
        <div className="space-y-3 text-[0.95rem] leading-relaxed text-text2">
          {item.description.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>
      </SheetDescription>

      {item.benefits?.length ? (
        <div>
          <h3 className="mb-2 text-sm font-bold">
            {item.status === 'shipped' ? 'Ce que tu peux faire' : 'Ce que tu pourras faire'}
          </h3>
          <ul className="list-disc space-y-1 pl-5 text-text2">
            {item.benefits.map((benefit) => (
              <li key={benefit}>{benefit}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <ol className="grid grid-cols-4 gap-1 text-xs" aria-label="Avancement">
        {ROADMAP_COLUMNS.map((column, index) => (
          <li
            key={column.status}
            aria-current={index === statusIndex ? 'step' : undefined}
            className={cn(
              'border-t-[3px] pt-2',
              index < statusIndex && 'border-sage text-foreground',
              index === statusIndex && 'border-cta font-bold text-foreground',
              index > statusIndex && 'border-line text-text3',
            )}
          >
            {column.shortLabel}
          </li>
        ))}
      </ol>

      {item.tryPath && item.status === 'shipped' ? (
        <Button asChild variant="soft" className="self-start">
          <a href={item.tryPath}>Essayer dans l’app</a>
        </Button>
      ) : null}

      <div className="flex items-center gap-4 rounded-2xl bg-surface2 p-4">
        {voteAllowed ? (
          isAuthenticated ? (
            <Button
              type="button"
              variant={liked ? 'default' : 'outline'}
              aria-pressed={liked}
              onClick={() => onToggleVote(item.slug, !liked)}
              data-testid="roadmap-like"
            >
              <Heart className={cn('size-4', liked && 'fill-current')} aria-hidden />
              J’aime
            </Button>
          ) : (
            <Button asChild variant="outline" data-testid="roadmap-like-login">
              <Link to="/auth/login" search={loginSearch}>
                <Heart className="size-4" aria-hidden />
                J’aime
              </Link>
            </Button>
          )
        ) : null}
        <div>
          <span className="block text-2xl font-extrabold" data-testid="roadmap-vote-count">
            {votes}
          </span>
          <span className="text-sm text-text2">
            {voteAllowed
              ? votes > 1
                ? 'personnes veulent cette fonctionnalité'
                : 'personne veut cette fonctionnalité'
              : 'j’aime avant la sortie'}
          </span>
        </div>
      </div>

      <RoadmapComments slug={item.slug} isAdmin={isAdmin} loginSearch={loginSearch} />
    </div>
  )
}

function RoadmapComments({
  slug,
  isAdmin,
  loginSearch,
}: {
  slug: string
  isAdmin: boolean
  loginSearch: { returnTo?: string }
}) {
  const { isAuthenticated, user } = useAuth()
  const comments = useRoadmapComments(slug)
  const addComment = useAddRoadmapComment(slug)
  const removeComment = useRemoveRoadmapComment(slug)
  const [body, setBody] = useState('')
  const [pinned, setPinned] = useState(false)
  const list = comments.data ?? []

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    if (!body.trim()) return
    addComment.mutate(
      { body, pinned: isAdmin && pinned },
      {
        onSuccess: () => {
          setBody('')
          setPinned(false)
        },
        onError: (error) => toast.error(error.message || 'Le commentaire n’a pas pu être publié.'),
      },
    )
  }

  return (
    <section aria-labelledby="roadmap-comments-title" className="flex flex-col gap-1">
      <h3 id="roadmap-comments-title" className="font-bold">
        {list.length > 0 ? `${list.length} commentaire${list.length > 1 ? 's' : ''}` : 'Commentaires'}
      </h3>
      {comments.isError ? (
        <p className="py-2 text-sm text-text3">Les commentaires ne sont pas disponibles pour le moment.</p>
      ) : list.length === 0 && !comments.isLoading ? (
        <p className="py-2 text-sm text-text3">Aucun commentaire pour l’instant. Donne ton avis en premier !</p>
      ) : null}
      <ul className="flex flex-col" data-testid="roadmap-comments">
        {list.map((comment) => {
          const mine = Boolean(user?.id) && comment.user_id === user?.id
          return (
            <li
              key={comment.id}
              className={cn(
                'flex gap-3 border-t border-line py-3',
                comment.is_pinned && 'rounded-xl border-0 bg-cta/10 px-3',
              )}
            >
              <span
                aria-hidden
                className={cn(
                  'grid size-8 shrink-0 place-items-center rounded-full text-sm font-extrabold',
                  comment.author_is_team ? 'bg-cta text-cta-fg' : 'bg-surface2 text-text2',
                )}
              >
                {comment.author_name.charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 text-sm">
                  <span className="font-bold">{comment.author_name}</span>
                  {comment.author_is_team ? (
                    <span className="rounded-full bg-cta px-2 text-[0.65rem] font-extrabold text-cta-fg">
                      ÉQUIPE RCOACH
                    </span>
                  ) : null}
                  <span className="text-text3">
                    {comment.is_pinned ? (
                      <>
                        <Pin className="mr-1 inline size-3" aria-hidden />
                        épinglé ·{' '}
                      </>
                    ) : null}
                    {formatRelativeDate(comment.created_at)}
                  </span>
                </p>
                <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-text2">
                  {comment.body}
                </p>
              </div>
              {mine || isAdmin ? (
                <button
                  type="button"
                  className="self-start rounded-full p-2 text-text3 hover:text-foreground"
                  aria-label={mine ? 'Supprimer mon commentaire' : 'Masquer ce commentaire'}
                  onClick={() => removeComment.mutate({ id: comment.id, moderate: !mine })}
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              ) : null}
            </li>
          )
        })}
      </ul>

      {isAuthenticated ? (
        <form onSubmit={submit} className="mt-2 flex flex-col gap-2">
          <label htmlFor="roadmap-comment" className="sr-only">
            Ajouter un commentaire
          </label>
          <Textarea
            id="roadmap-comment"
            value={body}
            maxLength={COMMENT_MAX_LENGTH}
            onChange={(event) => setBody(event.target.value)}
            placeholder="Ajouter un commentaire…"
            rows={3}
          />
          <div className="flex items-center gap-3">
            {isAdmin ? (
              <label className="flex items-center gap-2 text-sm text-text2">
                <input type="checkbox" checked={pinned} onChange={(event) => setPinned(event.target.checked)} />
                Épingler (réponse officielle)
              </label>
            ) : null}
            <Button type="submit" size="sm" className="ml-auto px-5" disabled={!body.trim() || addComment.isPending}>
              Publier
            </Button>
          </div>
        </form>
      ) : (
        <p className="mt-2 rounded-xl border border-line p-3 text-sm text-text2">
          <Link to="/auth/login" search={loginSearch} className="font-bold text-brand-accent">
            Connecte-toi
          </Link>{' '}
          pour commenter et aimer les fonctionnalités.
        </p>
      )}
    </section>
  )
}
