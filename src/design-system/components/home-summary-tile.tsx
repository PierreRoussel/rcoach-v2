import { Link } from '@tanstack/react-router'
import { ChevronRight, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'

type HomeSummaryTileProps = {
  to: string
  search?: Record<string, string>
  ariaLabel: string
  icon: LucideIcon
  title: string
  headerAddon?: ReactNode
  iconClassName?: string
  children: ReactNode
  className?: string
}

export function HomeSummaryTile({
  to,
  search,
  ariaLabel,
  icon: Icon,
  title,
  headerAddon,
  iconClassName,
  children,
  className,
}: HomeSummaryTileProps) {
  return (
    <Link
      to={to}
      search={search}
      className={cn(
        'block rounded-[20px] border-0 bg-surface px-5 py-4',
        'transition-colors active:bg-surface2/60',
        className,
      )}
    >
      {/* Action annoncée en tête du nom accessible, sans masquer le texte visible de la
          tuile (WCAG 2.5.3 : le nom contient ce qui est affiché). */}
      <span className="sr-only">{ariaLabel} : </span>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-full bg-surface2',
              iconClassName,
            )}
          >
            <Icon className="size-4" aria-hidden />
          </div>
          <p className="text-base font-bold text-foreground">{title}</p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {headerAddon}
          <ChevronRight className="size-4 text-text2" aria-hidden />
        </div>
      </div>

      <div className="mt-3">{children}</div>
    </Link>
  )
}

type HomeSummaryMetricProps = {
  value: string
  label: string
  tone?: 'default' | 'accent' | 'danger' | 'purple'
  className?: string
}

export function HomeSummaryMetric({
  value,
  label,
  tone = 'default',
  className,
}: HomeSummaryMetricProps) {
  return (
    <div className={cn('min-w-0', className)}>
      <p className={cn('leading-none', className)}>
        <span
          className={cn(
            'text-[1.65rem] font-bold tabular-nums tracking-tight',
            tone === 'accent' && 'text-sage',
            tone === 'purple' && 'text-brand-accent',
            tone === 'danger' && 'text-destructive',
            tone === 'default' && 'text-foreground',
          )}
        >
          {value}
        </span>
        <span className="ml-1 text-sm font-normal text-text2">{label}</span>
      </p>
    </div>
  )
}

export function HomeSummaryMetricDivider({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex shrink-0 items-center justify-center px-1 text-text2',
        className,
      )}
      aria-hidden
    >
      {children}
    </div>
  )
}

export function HomeSummaryMetricsRow({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex items-end gap-5', className)}>{children}</div>
  )
}

export function HomeSummaryTileFooter({
  left,
  right,
  className,
  rightClassName,
}: {
  left: ReactNode
  right?: ReactNode
  className?: string
  rightClassName?: string
}) {
  return (
    <div
      className={cn(
        'mt-2.5 flex items-center justify-between gap-3 text-sm text-text2',
        className,
      )}
    >
      <span>{left}</span>
      {right ? (
        <span
          className={cn(
            'shrink-0 text-right font-bold text-sage',
            rightClassName,
          )}
        >
          {right}
        </span>
      ) : null}
    </div>
  )
}

export function HomeSummaryProgress({
  value,
  label = 'Progression',
  className,
}: {
  value: number
  /** Nom accessible de la barre (`role="progressbar"`). */
  label?: string
  className?: string
}) {
  return (
    <Progress
      value={value}
      aria-label={label}
      className={cn(
        'mt-3 h-2 bg-surface2',
        '[&_[data-slot=progress-indicator]]:bg-accent-ui',
        className,
      )}
    />
  )
}

export function HomeSummaryTileSkeleton() {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="h-7 w-28 animate-pulse rounded bg-surface2" />
        <div className="h-7 w-24 animate-pulse rounded bg-surface2" />
      </div>
      <div className="h-2 animate-pulse rounded bg-surface2" />
      <div className="h-3 w-full animate-pulse rounded bg-surface2" />
    </div>
  )
}
