import {
  Activity,
  Bike,
  Flower2,
  Footprints,
  type LucideIcon,
  Mountain,
  Music,
  PersonStanding,
  Snowflake,
  Swords,
  Timer,
  Trophy,
  Volleyball,
  Waves,
  WavesLadder,
} from 'lucide-react'

import type { SportIconKey } from '@/lib/activity/sports'

const ICONS: Record<SportIconKey, LucideIcon> = {
  run: Footprints,
  walk: Footprints,
  bike: Bike,
  swim: WavesLadder,
  water: Waves,
  snow: Snowflake,
  mountain: Mountain,
  timer: Timer,
  flower: Flower2,
  person: PersonStanding,
  music: Music,
  ball: Volleyball,
  racket: Trophy,
  combat: Swords,
  activity: Activity,
}

export function SportIcon({ icon, className }: { icon: SportIconKey; className?: string }) {
  const Icon = ICONS[icon]
  return <Icon className={className} strokeWidth={1.75} aria-hidden />
}
