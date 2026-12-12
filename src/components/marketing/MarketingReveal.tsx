import { useEffect, useRef, useState, type ReactNode } from 'react'

import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { cn } from '@/lib/utils'

type RevealVariant = 'up' | 'left' | 'right' | 'scale' | 'fade'

type MarketingRevealProps = {
  children: ReactNode
  className?: string
  variant?: RevealVariant
  delayMs?: number
  /** Si true, anime dès le mount (hero above-the-fold). */
  immediate?: boolean
  as?: 'div' | 'section' | 'li' | 'article'
}

/**
 * Apparition au scroll (une fois). Pas de float infini — présence nette au moment où l’utilisateur regarde.
 */
export function MarketingReveal({
  children,
  className,
  variant = 'up',
  delayMs = 0,
  immediate = false,
  as: Component = 'div',
}: MarketingRevealProps) {
  const ref = useRef<HTMLElement | null>(null)
  const reducedMotion = usePrefersReducedMotion()
  const [visible, setVisible] = useState(immediate || reducedMotion)

  useEffect(() => {
    if (immediate || reducedMotion) {
      setVisible(true)
      return
    }

    const node = ref.current
    if (!node) {
      return
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { threshold: 0.16, rootMargin: '0px 0px -10% 0px' },
    )

    observer.observe(node)
    return () => observer.disconnect()
  }, [immediate, reducedMotion])

  return (
    <Component
      ref={ref as never}
      className={cn(
        'mkt-reveal',
        `mkt-reveal--${variant}`,
        visible && 'is-in',
        className,
      )}
      style={{ transitionDelay: visible ? `${delayMs}ms` : '0ms' }}
    >
      {children}
    </Component>
  )
}
