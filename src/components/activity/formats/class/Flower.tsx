import '@/components/activity/formats/class/class.css'

import { PETALS, petalGrowth, ZONES, type Zones } from '@/components/activity/formats/class/logic'
import { cn } from '@/lib/utils'

function Petal({ angle, length, width, opacity }: { angle: number; length: number; width: number; opacity: number }) {
  return (
    <ellipse
      cx="100"
      cy={100 - length / 2}
      rx={width}
      ry={length / 2}
      fill="var(--sport)"
      opacity={opacity}
      transform={`rotate(${angle} 100 100)`}
    />
  )
}

/** Pétales des zones travaillées, sinon ceux du temps passé. Décoratif : tout est écrit à côté. */
export function Flower({ zones = {}, seconds, breathing }: { zones?: Zones; seconds: number; breathing?: boolean }) {
  const byZone = Object.keys(zones).length > 0
  return (
    <svg viewBox="0 0 200 200" className={cn('size-full', breathing && 'class-breath')} aria-hidden>
      {ZONES.map(({ key }, index) => {
        const level = byZone ? (zones[key] ?? 0) : 0
        return (
          <Petal
            key={key}
            angle={index * 60}
            length={byZone ? 50 + level * 14 : 92}
            width={byZone ? 15 + level * 3 : 21}
            opacity={level ? 0.3 + level * 0.2 : 0.14}
          />
        )
      })}
      {byZone
        ? null
        : petalGrowth(seconds).map((growth, index) => {
            const second = index >= PETALS
            return (
              <Petal
                key={index}
                angle={index * 60 + (second ? 30 : 0)}
                length={(second ? 84 : 92) * (0.45 + 0.55 * growth)}
                width={(second ? 15 : 21) * (0.6 + 0.4 * growth)}
                opacity={second ? 0.4 : 0.62}
              />
            )
          })}
    </svg>
  )
}
