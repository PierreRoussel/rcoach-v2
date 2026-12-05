import { MacroSplitRing } from '@/components/nutrition/MacroSplitRing'
import { DIET_ACCENT_RING } from '@/lib/nutrition/diet-theme'
import { formatCalories } from '@/lib/nutrition/nutrient-math'
import { cn } from '@/lib/utils'

type CalorieRingGaugeProps = {
  consumed: number
  target: number
  className?: string
}

const RING_SIZE = 148
const RING_STROKE = 10
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2

export function CalorieRingGauge({
  consumed,
  target,
  className,
}: CalorieRingGaugeProps) {
  const isOverTarget = target > 0 && consumed > target
  const remaining = Math.max(0, target - consumed)
  const overBy = Math.max(0, consumed - target)
  const centerValue = isOverTarget ? overBy : remaining
  const progress = target > 0 ? Math.min(consumed / target, 1) : 0

  return (
    <div
      className={cn('relative flex size-[148px] shrink-0 items-center justify-center', className)}
      aria-label={
        isOverTarget
          ? `${formatCalories(centerValue)} calories en trop`
          : `${formatCalories(centerValue)} calories restantes`
      }
    >
      <MacroSplitRing
        progress={progress}
        radius={RING_RADIUS}
        strokeWidth={RING_STROKE}
        size={RING_SIZE}
        isOverTarget={isOverTarget}
        accentClassName={DIET_ACCENT_RING}
        className="size-full"
      />
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <div className="text-4xl leading-none font-bold tracking-[-0.02em] text-foreground tabular-nums">
          {formatCalories(centerValue)}
        </div>
        <div
          className={cn(
            'mt-1 text-[13px]',
            isOverTarget ? 'text-[var(--nutrient-warning-fg)]' : 'text-text2',
          )}
        >
          {isOverTarget ? 'en trop' : 'restantes'}
        </div>
      </div>
    </div>
  )
}
