import { useRef, useState, type PointerEvent } from 'react'

import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { cn } from '@/lib/utils'

type MarketingPhoneProps = {
  src: string
  alt: string
  className?: string
  pose?: 'hero' | 'left' | 'mid' | 'right'
  priority?: boolean
  /** Suivi du pointeur (hero) — plus vivant qu’un float CSS. */
  interactive?: boolean
}

export function MarketingPhone({
  src,
  alt,
  className,
  pose = 'hero',
  priority = false,
  interactive = false,
}: MarketingPhoneProps) {
  const reducedMotion = usePrefersReducedMotion()
  const shellRef = useRef<HTMLDivElement | null>(null)
  const [tilting, setTilting] = useState(false)

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!interactive || reducedMotion) {
      return
    }
    const shell = shellRef.current
    if (!shell) {
      return
    }
    const rect = shell.getBoundingClientRect()
    const x = (event.clientX - rect.left) / rect.width - 0.5
    const y = (event.clientY - rect.top) / rect.height - 0.5
    shell.style.setProperty('--mkt-ry', `${(-12 + x * 22).toFixed(2)}deg`)
    shell.style.setProperty('--mkt-rx', `${(8 - y * 16).toFixed(2)}deg`)
    setTilting(true)
  }

  function onPointerLeave() {
    if (!interactive || reducedMotion) {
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
          pose === 'hero' && 'marketing-phone-shell--hero',
          pose === 'left' && 'marketing-phone-shell--left',
          pose === 'mid' && 'marketing-phone-shell--mid',
          pose === 'right' && 'marketing-phone-shell--right',
          interactive && 'is-interactive',
          tilting && 'is-tilting',
        )}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
      >
        <div className="marketing-phone-frame">
          <img
            src={src}
            alt={alt}
            width={1080}
            height={1920}
            decoding="async"
            loading={priority ? 'eager' : 'lazy'}
            fetchPriority={priority ? 'high' : 'auto'}
            draggable={false}
          />
        </div>
      </div>
    </div>
  )
}
