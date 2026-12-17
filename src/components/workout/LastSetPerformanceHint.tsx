import { cn } from '@/lib/utils'

type LastSetPerformanceHintProps = {
  summary: string | null | undefined
  className?: string
}

export function LastSetPerformanceHint({
  summary,
  className,
}: LastSetPerformanceHintProps) {
  if (!summary) {
    return (
      <span
        className={cn('block truncate text-center text-xs leading-tight text-text3', className)}
      >
        <span aria-hidden>—</span>
        <span className="sr-only">Pas de performance précédente</span>
      </span>
    )
  }

  return (
    <span
      className={cn(
        'block truncate text-center text-xs font-data leading-tight text-text2',
        className,
      )}
      title={summary}
    >
      {summary}
    </span>
  )
}
