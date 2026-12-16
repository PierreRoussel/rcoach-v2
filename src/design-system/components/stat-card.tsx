import { cn } from '@/lib/utils'

type StatCardProps = {
  icon: React.ReactNode
  value: string
  label: string
  sub?: string
  tone?: 'primary' | 'secondary' | 'accent' | 'purple'
  className?: string
  /** Rend la carte cliquable (filtre, lien d'ancre…). */
  onClick?: () => void
  /** État sélectionné d'une carte cliquable. */
  active?: boolean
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
  onClick,
  active = false,
}: StatCardProps) {
  const Root = onClick ? 'button' : 'div'
  return (
    <Root
      {...(onClick ? { type: 'button' as const, onClick, 'aria-pressed': active } : {})}
      className={cn(
        'flex flex-col gap-2 rounded-[20px] bg-surface p-4 text-left',
        onClick && 'cursor-pointer transition-colors hover:bg-surface2/60',
        active && 'ring-2 ring-accent-ui',
        className,
      )}
    >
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
    </Root>
  )
}
