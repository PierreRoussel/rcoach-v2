import { Skeleton } from '@/components/ui/skeleton'

type CoachPageSkeletonProps = {
  /** Forme reprise de l'écran réel (rule 31 : squelettes plutôt que texte « Chargement… »). */
  variant: 'dashboard' | 'record' | 'editor'
}

function Block({ className }: { className: string }) {
  return <Skeleton className={`rounded-[20px] bg-surface ${className}`} />
}

export function CoachPageSkeleton({ variant }: CoachPageSkeletonProps) {
  return (
    <div className="space-y-4" aria-busy="true" data-testid="coach-page-skeleton">
      <span className="sr-only" role="status">
        Chargement…
      </span>
      {variant === 'dashboard' ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, index) => (
              <Block key={index} className="h-24" />
            ))}
          </div>
          <div className="space-y-2">
            {Array.from({ length: 5 }, (_, index) => (
              <Block key={index} className="h-14 rounded-[12px]" />
            ))}
          </div>
        </>
      ) : null}
      {variant === 'record' ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <Block key={index} className="h-44" />
          ))}
        </div>
      ) : null}
      {variant === 'editor' ? (
        <>
          <Skeleton className="h-10 w-64 max-w-full rounded-[12px] bg-surface" />
          <Block className="h-28" />
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <Block className="h-80" />
            <Block className="h-80" />
          </div>
        </>
      ) : null}
    </div>
  )
}
