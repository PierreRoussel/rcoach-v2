import { ChevronRight, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

/**
 * Rule 35/36 : carte `surface` en aplat (ni bordure, ni ombre, ni dégradé) ; le ton
 * passe par l'icône et le libellé d'action, jamais par la couleur du fond seule.
 */
const toneStyles = {
  warning: {
    iconWrap: 'bg-surface2 text-flame',
    eyebrow: 'font-body text-xs font-semibold uppercase tracking-wide text-flame',
    action: 'font-body text-sm font-semibold text-flame',
  },
  encouraging: {
    iconWrap: 'bg-surface2 text-sage',
    eyebrow: 'font-body text-xs font-semibold uppercase tracking-wide text-sage',
    action: 'font-body text-sm font-semibold text-sage',
  },
  primary: {
    iconWrap: 'bg-surface2 text-accent-ui',
    eyebrow: 'font-body text-xs font-semibold uppercase tracking-wide text-text2',
    action: 'font-body text-sm font-semibold text-foreground',
  },
} as const

export type HomeNotificationTileTone = keyof typeof toneStyles

type HomeNotificationTileProps = {
  tone?: HomeNotificationTileTone
  eyebrow: string
  title: string
  actionLabel?: string
  actionIcon?: LucideIcon
  icon: LucideIcon
  onClick: () => void
  ariaLabel: string
  trailing?: ReactNode
  className?: string
}

export function HomeNotificationTile({
  tone = 'warning',
  eyebrow,
  title,
  actionLabel,
  actionIcon: ActionIcon,
  icon: Icon,
  onClick,
  ariaLabel,
  trailing,
  className,
}: HomeNotificationTileProps) {
  const styles = toneStyles[tone]

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={cn(
        'block w-full rounded-[20px] bg-surface px-4 py-4 text-left transition-transform duration-120 active:scale-[0.99] motion-reduce:active:scale-100',
        className,
      )}
    >
      <div className="flex items-center gap-3">
        <div
          className={cn(
            'flex size-11 shrink-0 items-center justify-center rounded-full',
            styles.iconWrap,
          )}
        >
          <Icon className="size-[18px]" strokeWidth={2} aria-hidden />
        </div>

        <div className="min-w-0 flex-1">
          <p className={styles.eyebrow}>{eyebrow}</p>
          <p className="mt-0.5 font-body text-sm font-bold leading-snug text-foreground">
            {title}
          </p>
          {actionLabel ? (
            <p className={cn('mt-2 flex items-center gap-1.5', styles.action)}>
              {ActionIcon ? (
                <ActionIcon className="size-3.5 shrink-0" strokeWidth={2} aria-hidden />
              ) : null}
              {actionLabel}
            </p>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1 self-center pl-0.5">
          {trailing}
          <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
        </div>
      </div>
    </button>
  )
}
