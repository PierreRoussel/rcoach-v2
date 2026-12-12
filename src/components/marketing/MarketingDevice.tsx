import { useRef, useState, type PointerEvent, type ReactNode } from 'react'

import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { cn } from '@/lib/utils'

type MarketingDeviceProps = {
  children: ReactNode
  className?: string
  pose?: 'hero' | 'left' | 'mid' | 'right' | 'flat'
  interactiveTilt?: boolean
  /** Accessible name for the fake device. */
  label: string
}

/**
 * Coque téléphone marketing — contenu HTML interactif (pas une capture PNG).
 */
export function MarketingDevice({
  children,
  className,
  pose = 'flat',
  interactiveTilt = false,
  label,
}: MarketingDeviceProps) {
  const reducedMotion = usePrefersReducedMotion()
  const shellRef = useRef<HTMLDivElement | null>(null)
  const [tilting, setTilting] = useState(false)

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!interactiveTilt || reducedMotion) {
      return
    }
    const shell = shellRef.current
    if (!shell) {
      return
    }
    const rect = shell.getBoundingClientRect()
    const x = (event.clientX - rect.left) / rect.width - 0.5
    const y = (event.clientY - rect.top) / rect.height - 0.5
    shell.style.setProperty('--mkt-ry', `${(-10 + x * 18).toFixed(2)}deg`)
    shell.style.setProperty('--mkt-rx', `${(6 - y * 12).toFixed(2)}deg`)
    setTilting(true)
  }

  function onPointerLeave() {
    if (!interactiveTilt || reducedMotion) {
      return
    }
    const shell = shellRef.current
    if (!shell) {
      return
    }
    shell.style.removeProperty('--mkt-ry')
    shell.style.removeProperty('--mkt-rx')
    setTilting(false)
  }

  return (
    <div className={cn('marketing-phone-stage mx-auto w-full', className)}>
      <div
        ref={shellRef}
        className={cn(
          'marketing-phone-shell',
          pose !== 'flat' && `marketing-phone-shell--${pose}`,
          pose === 'flat' && 'marketing-phone-shell--flat',
          interactiveTilt && 'is-interactive',
          tilting && 'is-tilting',
        )}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
      >
        <div
          className="marketing-phone-frame marketing-phone-frame--live"
          role="region"
          aria-label={label}
        >
          <div className="mkt-demo-screen">{children}</div>
        </div>
      </div>
    </div>
  )
}
