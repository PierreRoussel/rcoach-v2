import { cn } from '@/lib/utils'

export function OccupancyBar({
  taken,
  seats,
  tone = 'sage',
  className,
}: {
  taken: number
  seats: number
  tone?: 'sage' | 'accent'
  className?: string
}) {
  return (
    <div aria-hidden className={cn('h-2 overflow-hidden rounded-full bg-surface2', className)}>
      <div
        className={cn('h-full rounded-full', tone === 'sage' ? 'bg-sage' : 'bg-accent-ui')}
        style={{ width: `${Math.min(100, (taken / Math.max(1, seats)) * 100)}%` }}
      />
    </div>
  )
}
