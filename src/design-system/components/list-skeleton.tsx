import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

type ListSkeletonProps = {
  /** Nombre de lignes / cartes fantômes. */
  rows?: number
  /**
   * `cards` : cartes `surface` autonomes (fond de page).
   * `rows` : lignes à placer DANS une carte `surface` (listes, historiques).
   */
  variant?: 'cards' | 'rows'
  /** Texte lu par les lecteurs d'écran. */
  label?: string
  className?: string
}

/** Chargement d'une liste : gabarit carte sans saut de mise en page (rule 36). */
export function ListSkeleton({
  rows = 3,
  variant = 'cards',
  label = 'Chargement',
  className,
}: ListSkeletonProps) {
  const items = Array.from({ length: Math.max(1, rows) }, (_, index) => index)

  return (
    <div
      role="status"
      aria-busy="true"
      data-testid="list-skeleton"
      className={cn(variant === 'cards' ? 'space-y-3' : 'divide-y divide-line', className)}
    >
      <span className="sr-only">{label}</span>
      {items.map((index) =>
        variant === 'cards' ? (
          <div key={index} className="space-y-3 rounded-[20px] bg-surface p-5">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-4/5" />
            <Skeleton className="h-3 w-3/5" />
          </div>
        ) : (
          <div key={index} className="flex items-center gap-3 px-5 py-4">
            <Skeleton className="size-10 shrink-0 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3.5 w-1/2" />
              <Skeleton className="h-3 w-3/4" />
            </div>
          </div>
        ),
      )}
    </div>
  )
}
