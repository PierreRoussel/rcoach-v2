import { Link } from '@tanstack/react-router'
import { ChevronDown, Pause, Play, Square } from 'lucide-react'
import type { ReactNode } from 'react'

import { ActivityShell } from '@/components/activity/ActivityShell'
import { activityFormat } from '@/components/activity/formats/registry'
import { LiveActionButton } from '@/components/activity/parts'
import { Button } from '@/components/ui/button'
import { useActivityClock } from '@/hooks/useActivitySeconds'
import { useScreenWakeLock } from '@/hooks/useScreenWakeLock'
import { useActivityStore } from '@/lib/activity/activity-store'
import { activityStatus } from '@/lib/activity/session'
import type { ActivityDraft } from '@/lib/activity/types'
import { cn } from '@/lib/utils'

function RoundControl({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <button
        type="button"
        aria-label={label}
        onClick={onClick}
        className="grid size-16 place-items-center rounded-full bg-surface outline-none transition-transform focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus active:scale-[0.97] motion-reduce:active:scale-100"
      >
        {children}
      </button>
      <span className="text-[13px] text-text2" aria-hidden>
        {label}
      </span>
    </div>
  )
}

/** Cadre commun : état en haut, contenu du format au centre, trois commandes en bas. */
export function ActivityLive({ draft }: { draft: ActivityDraft }) {
  const { pause, resume, finish, mark, undoMark } = useActivityStore.getState()
  const { seconds, startsIn } = useActivityClock(draft)
  const paused = activityStatus(draft.events) === 'paused'
  const format = activityFormat(draft.format)
  const props = { draft, seconds, startsIn, paused, mark, undoMark, finish }
  const mainPause = format.pauseIsMain?.(draft) ?? false
  useScreenWakeLock(!paused)

  return (
    <ActivityShell color={format.color} testId="activity-live" className="justify-between gap-6 pb-2">
      <div className="flex items-center justify-between gap-3">
        <h1 className="flex min-w-0 items-center gap-2 rounded-2xl bg-surface px-3.5 py-1.5 text-sm font-semibold">
          <span className="size-2 shrink-0 rounded-full bg-(--sport)" aria-hidden />
          <span className="truncate">{draft.sportLabel}</span>
        </h1>
        <div className="flex shrink-0 items-center gap-1">
          <span role="status" className="text-sm text-text2">
            {paused ? 'En pause' : startsIn > 0 ? 'Prépare-toi' : 'En cours'}
          </span>
          <Button variant="ghost" size="icon" asChild>
            <Link to="/app" aria-label="Réduire la séance">
              <ChevronDown className="size-5" />
            </Link>
          </Button>
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-evenly gap-6">
        <format.Live {...props} />
      </div>

      <div
        className={cn(
          'grid items-start gap-3',
          mainPause ? 'grid-cols-[minmax(0,1fr)_72px]' : 'grid-cols-[72px_minmax(0,1fr)_72px]',
        )}
      >
        {mainPause ? (
          <LiveActionButton onClick={paused ? resume : pause}>{paused ? 'Reprendre' : 'Pause'}</LiveActionButton>
        ) : paused ? (
          <RoundControl label="Reprendre" onClick={resume}>
            <Play className="size-6 fill-current" aria-hidden />
          </RoundControl>
        ) : (
          <RoundControl label="Pause" onClick={pause}>
            <Pause className="size-6 fill-current" aria-hidden />
          </RoundControl>
        )}
        {mainPause ? null : <div>{format.LiveAction ? <format.LiveAction {...props} /> : null}</div>}
        <RoundControl label="Terminer" onClick={() => finish()}>
          <Square className="size-5 fill-current" aria-hidden />
        </RoundControl>
      </div>
    </ActivityShell>
  )
}
