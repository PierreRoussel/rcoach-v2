import { useCoachGroupClassesToday } from '@/hooks/useCoachGroupClasses'
import { cn } from '@/lib/utils'

/** Réservations reçues depuis la dernière visite de la page Cours. */
export function NewBookingsCount({ className }: { className?: string }) {
  const count = useCoachGroupClassesToday().data?.new_bookings ?? 0
  if (count === 0) return null
  return (
    <span
      className={cn(
        'inline-flex min-w-6 items-center justify-center rounded-full bg-surface px-1.5 py-0.5 text-xs font-bold tabular-nums',
        className,
      )}
    >
      {count > 99 ? '99+' : count}
      <span className="sr-only">{count > 1 ? ' nouvelles réservations' : ' nouvelle réservation'}</span>
    </span>
  )
}
