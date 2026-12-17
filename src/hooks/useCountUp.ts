import { useEffect, useRef, useState } from 'react'

import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { countUpValue } from '@/lib/ui/count-up'

/**
 * Compteur animé (rAF) de la valeur affichée vers `target` : depuis 0 au montage, puis depuis
 * la valeur courante à chaque changement. En `prefers-reduced-motion`, renvoie la cible telle quelle.
 */
export function useCountUp(target: number, durationMs = 600): number {
  const reduced = usePrefersReducedMotion()
  const [display, setDisplay] = useState(0)
  const displayRef = useRef(0)

  useEffect(() => {
    if (reduced) {
      displayRef.current = target
      return
    }
    const from = displayRef.current
    if (from === target) return
    let frame = 0
    const start = performance.now()
    const tick = (now: number) => {
      const progress = durationMs > 0 ? (now - start) / durationMs : 1
      const value = countUpValue(from, target, progress)
      displayRef.current = value
      setDisplay(value)
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [target, durationMs, reduced])

  return reduced ? target : display
}
