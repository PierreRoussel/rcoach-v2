import { useEffect, useState, type ReactNode } from 'react'

const STORY_WIDTH = 360
const STORY_HEIGHT = 640

function computeScale(reservedHeight: number) {
  if (typeof window === 'undefined') {
    return 1
  }
  const byWidth = (Math.min(window.innerWidth, 512) - 32) / STORY_WIDTH
  const byHeight = (window.innerHeight - reservedHeight) / STORY_HEIGHT
  return Math.max(0.6, Math.min(1.6, byWidth, byHeight))
}

/** Story 360 × 640 mise à l'échelle du viewport (web responsive), centrée. */
export function ScaledStory({
  children,
  reservedHeight = 140,
}: {
  children: ReactNode
  /** Hauteur réservée à l'en-tête / CTA au-dessus du pli. */
  reservedHeight?: number
}) {
  const [scale, setScale] = useState(() => computeScale(reservedHeight))

  useEffect(() => {
    const update = () => setScale(computeScale(reservedHeight))
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [reservedHeight])

  return (
    <div
      className="mx-auto overflow-hidden rounded-3xl shadow-lg"
      style={{ width: STORY_WIDTH * scale, height: STORY_HEIGHT * scale }}
    >
      <div style={{ transform: `scale(${scale})`, transformOrigin: 'top left' }}>{children}</div>
    </div>
  )
}
