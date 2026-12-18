import { cn } from '@/lib/utils'

type SegmentedProgressProps = {
  total: number
  filled: number
  label?: string
  /** Texte lu par les lecteurs d'écran (défaut : « Étape X sur N »). */
  valueText?: string
  className?: string
}

/** Barre de progression fine en segments, remplissage animé (reduced-motion : instantané). */
export function SegmentedProgress({
  total,
  filled,
  label = 'Progression',
  valueText,
  className,
}: SegmentedProgressProps) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={filled}
      aria-valuetext={valueText ?? `Étape ${Math.max(1, filled)} sur ${total}`}
      className={cn('flex gap-1.5', className)}
    >
      {Array.from({ length: total }, (_, index) => (
        <span key={index} className="ob-seg h-1 flex-1 overflow-hidden rounded bg-line">
          <i
            className="block h-full w-full bg-foreground"
            style={{ transform: `scaleX(${index < filled ? 1 : 0})` }}
          />
        </span>
      ))}
    </div>
  )
}
