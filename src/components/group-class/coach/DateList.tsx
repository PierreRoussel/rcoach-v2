import { capitalize } from '@/lib/group-class/format'
import { formatDateKey } from '@/lib/group-class/recurrence'
import { cn } from '@/lib/utils'

export function DateList({ dates, columns = false }: { dates: string[]; columns?: boolean }) {
  return (
    <ol className={cn('grid', columns && 'grid-cols-2 gap-x-5')}>
      {dates.map((date, index) => (
        <li
          key={date}
          className={cn(
            'flex min-h-11 items-center gap-3 border-line text-sm',
            index >= (columns ? 2 : 1) && 'border-t',
          )}
        >
          <span className="w-5 text-[13px] text-text2 tabular-nums">{index + 1}</span>
          <span className="font-semibold">{capitalize(formatDateKey(date))}</span>
        </li>
      ))}
    </ol>
  )
}
