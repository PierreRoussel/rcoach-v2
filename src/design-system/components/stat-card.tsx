import { cn } from '@/lib/utils'

type StatCardProps = {
  icon: React.ReactNode
  value: string
  label: string
  sub?: string
  tone?: 'primary' | 'secondary' | 'accent' | 'purple'
  className?: string
}

const iconToneClasses: Record<NonNullable<StatCardProps['tone']>, string> = {
  primary: 'text-brand-accent',
  secondary: 'text-sage',
  accent: 'text-brand-accent',
  purple: 'text-brand-accent',
}

export function StatCard({
  icon,
  value,
  label,
  sub,
  tone = 'primary',
  className,
}: StatCardProps) {
  return (
    <div className={cn('flex flex-col gap-2 rounded-[20px] bg-surface p-4', className)}>
      <div
        className={cn(
          'flex size-9 items-center justify-center rounded-xl bg-surface2',
          iconToneClasses[tone],
        )}
      >
        {icon}
      </div>
      <div className="text-2xl leading-none font-bold tabular-nums text-foreground">
        {value}
      </div>
      <div className="text-sm font-semibold text-text2">{label}</div>
      {sub ? <div className="text-xs text-text3">{sub}</div> : null}
    </div>
  )
}
