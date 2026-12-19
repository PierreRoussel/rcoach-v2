import { Check, Heart, MessageCircle } from 'lucide-react'

import { categoryLabel, type RoadmapItem } from '@/lib/roadmap/roadmap'
import { cn } from '@/lib/utils'

type RoadmapCardProps = {
  item: RoadmapItem
  votes: number
  comments: number
  liked: boolean
  onOpen: (slug: string) => void
}

export function RoadmapCard({ item, votes, comments, liked, onOpen }: RoadmapCardProps) {
  const shipped = item.status === 'shipped'
  return (
    <button
      type="button"
      onClick={() => onOpen(item.slug)}
      data-testid={`roadmap-card-${item.slug}`}
      className="w-full rounded-2xl bg-surface p-4 text-left shadow-sm transition-transform hover:-translate-y-0.5 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus motion-reduce:hover:translate-y-0"
    >
      <span className="mb-2 flex flex-wrap gap-1.5">
        <span className="rounded-full bg-surface2 px-2 py-0.5 text-xs font-bold text-text2">
          {categoryLabel(item.category)}
        </span>
        {item.community ? (
          <span className="rounded-full bg-sage/15 px-2 py-0.5 text-xs font-bold text-sage">
            Proposée par la communauté
          </span>
        ) : null}
      </span>
      <span className="block text-[0.95rem] font-bold leading-snug text-foreground">{item.title}</span>
      <span className="mt-1.5 block text-sm leading-relaxed text-text2">{item.summary}</span>
      <span className="mt-3 flex items-center gap-3 text-xs text-text3">
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-bold',
            liked && !shipped ? 'border-cta bg-cta/20 text-brand-accent' : 'border-line text-text2',
            shipped && 'border-dashed opacity-70',
          )}
        >
          <Heart className={cn('size-3.5', liked && 'fill-current')} aria-hidden />
          <span className="sr-only">J’aime :</span>
          {votes}
        </span>
        <span className="inline-flex items-center gap-1">
          <MessageCircle className="size-3.5" aria-hidden />
          <span className="sr-only">Commentaires :</span>
          {comments}
        </span>
        {item.version ? (
          <span className={cn('ml-auto inline-flex items-center gap-1 font-bold', shipped ? 'text-sage' : 'text-text2')}>
            {shipped ? <Check className="size-3.5" aria-hidden /> : null}v{item.version}
          </span>
        ) : item.period ? (
          <span className="ml-auto font-semibold text-text2">{item.period}</span>
        ) : null}
      </span>
    </button>
  )
}
