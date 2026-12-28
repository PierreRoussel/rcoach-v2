import { cn } from '@/lib/utils'

/** Goutte pleine = notée, contour pointillé = estimée. */
export function PeriodDrop({ kind, className }: { kind: 'noted' | 'estimated'; className?: string }) {
  return (
    <svg viewBox="0 0 12 14" className={cn('h-3 w-2.5 text-flame', className)} aria-hidden>
      <path
        d="M6 1.2C7.9 3.8 10.3 6 10.3 8.8A4.3 4.3 0 0 1 6 13a4.3 4.3 0 0 1-4.3-4.2C1.7 6 4.1 3.8 6 1.2Z"
        fill={kind === 'noted' ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.3"
        strokeDasharray={kind === 'noted' ? undefined : '1.8 1.5'}
      />
    </svg>
  )
}
