import { Link, useNavigate, useRouter } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'

import { ActivityShell } from '@/components/activity/ActivityShell'
import { activityFormat } from '@/components/activity/formats/registry'
import { Button } from '@/components/ui/button'
import { useActivityStore } from '@/lib/activity/activity-store'
import { readRecentSetup, rememberSetup } from '@/lib/activity/recent-setup'
import type { Sport } from '@/lib/activity/sports'
import type { ActivitySetup } from '@/lib/activity/types'
import { describeActionError } from '@/lib/ui/query-error'
import { confirmReplaceActiveWorkout } from '@/lib/workout/replace-active-workout'

/** « Préparer » : les réglages du format, repris de la dernière fois, puis le départ. */
export function SportSetup({ sport }: { sport: Sport }) {
  const navigate = useNavigate()
  const router = useRouter()
  const start = useActivityStore((state) => state.start)
  const format = activityFormat(sport.format)
  const [setup, setSetup] = useState<ActivitySetup>(() => ({
    ...format.defaultSetup?.(sport.key),
    ...readRecentSetup(sport.key),
  }))
  const [busy, setBusy] = useState(false)
  const [startError, setStartError] = useState<unknown>(null)

  const external = format.externalStart?.(setup) ?? null
  const setupError = format.setupError?.(setup, sport.key) ?? null
  const countdown = format.countdownSeconds?.(setup) ?? 0
  const problem = setupError ?? (startError ? describeActionError(startError, 'Impossible de démarrer.') : null)

  async function handleStart() {
    setBusy(true)
    setStartError(null)
    try {
      if (!(await confirmReplaceActiveWorkout())) return
      rememberSetup(sport.key, setup)
      if (external) {
        router.history.push(await external.run())
        return
      }
      await start(sport, setup, countdown)
      await navigate({ to: '/app/sport/live' })
    } catch (error) {
      setStartError(error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <ActivityShell color={format.color} testId="activity-setup">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" asChild>
          <Link to="/app/sport" aria-label="Changer de sport">
            <ArrowLeft className="size-5" />
          </Link>
        </Button>
        <h1 className="min-w-0 truncate text-xl font-bold">{sport.label}</h1>
      </div>

      {format.Setup ? (
        <format.Setup
          sportKey={sport.key}
          setup={setup}
          onChange={(next) => setSetup((current) => ({ ...current, ...next }))}
        />
      ) : null}

      <div className="mt-auto space-y-2 pb-2">
        {problem ? (
          <p role="alert" className="text-sm text-destructive">
            {problem}
          </p>
        ) : null}
        <Button type="button" variant="pill" disabled={busy || setupError !== null} onClick={() => void handleStart()}>
          {external?.label ?? (countdown > 0 ? `Démarrer dans ${countdown} s` : 'Démarrer')}
        </Button>
      </div>
    </ActivityShell>
  )
}
