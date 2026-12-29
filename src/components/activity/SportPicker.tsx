import { Link, useNavigate } from '@tanstack/react-router'
import { Dumbbell, X } from 'lucide-react'
import { type CSSProperties, useState } from 'react'

import { activityFormat, needsSetup } from '@/components/activity/formats/registry'
import { SportIcon } from '@/components/activity/SportIcon'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useActivityStore } from '@/lib/activity/activity-store'
import { readRecentSports } from '@/lib/activity/recent-sports'
import {
  MAX_SPORT_LABEL,
  OTHER_SPORT,
  searchSports,
  sortSportsByRecent,
  type Sport,
  SUGGESTED_SPORTS,
} from '@/lib/activity/sports'
import { cn } from '@/lib/utils'
import { confirmReplaceActiveWorkout } from '@/lib/workout/replace-active-workout'

const TILE = cn(
  'flex min-h-[92px] min-w-0 flex-col items-center justify-center gap-2 rounded-[20px] bg-surface px-1.5 py-3 text-center text-sm font-semibold text-foreground no-underline',
  'transition-transform active:scale-[0.97] motion-reduce:active:scale-100 disabled:opacity-50',
  'outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus',
)

const MODES = [
  { value: 'live', label: 'Je commence' },
  { value: 'past', label: 'Déjà faite' },
] as const

export function SportPicker() {
  const navigate = useNavigate()
  const start = useActivityStore((state) => state.start)
  const [mode, setMode] = useState<(typeof MODES)[number]['value']>('live')
  const [query, setQuery] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [busy, setBusy] = useState(false)
  const [ordered] = useState(() => sortSportsByRecent(readRecentSports()))

  const typed = query.trim().slice(0, MAX_SPORT_LABEL)
  const results = searchSports(typed, ordered)
  const visible = typed || showAll ? results : results.slice(0, SUGGESTED_SPORTS)
  const other: Sport = typed ? { ...OTHER_SPORT, label: typed } : OTHER_SPORT

  async function choose(sport: Sport) {
    const search = { sport: sport.key, nom: sport.key === OTHER_SPORT.key ? sport.label : undefined }
    if (mode === 'past') {
      await navigate({ to: '/app/sport/past', search })
      return
    }
    if (needsSetup(sport)) {
      await navigate({ to: '/app/sport', search })
      return
    }
    setBusy(true)
    try {
      if (!(await confirmReplaceActiveWorkout())) return
      await start(sport, activityFormat(sport.format).defaultSetup?.(sport.key))
      await navigate({ to: '/app/sport/live' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[28px] font-bold leading-[1.15] tracking-[-0.01em]">Quel sport ?</h1>
        <Button variant="ghost" size="icon" asChild>
          <Link to="/app/sessions" aria-label="Fermer">
            <X className="size-5" />
          </Link>
        </Button>
      </div>

      <div role="group" aria-label="Quand" className="grid grid-cols-2 gap-1 rounded-2xl bg-surface p-1">
        {MODES.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={mode === value}
            onClick={() => setMode(value)}
            className={cn(
              'min-h-11 rounded-xl text-sm outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus',
              mode === value ? 'bg-surface2 font-bold' : 'font-semibold text-text2',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <Input
        type="search"
        value={query}
        maxLength={MAX_SPORT_LABEL}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Chercher un sport"
        aria-label="Chercher un sport"
      />

      <div className="grid grid-cols-3 gap-2.5" data-testid="sport-grid">
        {!typed && mode === 'live' ? (
          <Link to="/app/workout/active" className={TILE}>
            <Dumbbell className="size-7 text-accent-ui" strokeWidth={1.75} aria-hidden />
            Musculation
          </Link>
        ) : null}
        {visible.map((sport) => (
          <button
            key={sport.key}
            type="button"
            disabled={busy}
            className={TILE}
            style={{ '--sport': activityFormat(sport.format).color } as CSSProperties}
            onClick={() => void choose(sport)}
          >
            <SportIcon icon={sport.icon} className="size-7 text-(--sport)" />
            <span className="w-full [overflow-wrap:anywhere]">{sport.label}</span>
          </button>
        ))}
        {typed || showAll ? (
          <button type="button" disabled={busy} className={TILE} onClick={() => void choose(other)}>
            <SportIcon icon="activity" className="size-7 text-text3" />
            <span className="w-full [overflow-wrap:anywhere]">{typed ? `Ajouter « ${typed} »` : other.label}</span>
          </button>
        ) : null}
      </div>

      {!typed && !showAll ? (
        <Button type="button" variant="tonal" className="w-full" onClick={() => setShowAll(true)}>
          Voir tous les sports
        </Button>
      ) : null}
    </div>
  )
}
