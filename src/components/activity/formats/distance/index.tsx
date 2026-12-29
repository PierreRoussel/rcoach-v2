import type { ActivityFormatDefinition, FieldsProps, LiveProps, RecapProps } from '@/components/activity/formats/contract'
import {
  buildDistanceResult,
  distanceFieldsError,
  distanceSummary,
  formatKilometers,
  LAP,
  lapDurations,
  lapHeights,
  paceSeconds,
} from '@/components/activity/formats/distance/logic'
import { LiveActionButton, LiveDuration, RecapCard } from '@/components/activity/parts'
import { Input } from '@/components/ui/input'
import { formatClock } from '@/lib/activity/format'
import { activityMarks, splitDurations } from '@/lib/activity/session'
import type { ActivityView } from '@/lib/activity/types'

const WIDTH = 100
const HEIGHT = 40
/** Barres neutres quand aucun tour n'a été marqué. */
const PLAIN_LAPS = [6, 5, 5, 4, 4, 3]

function LapBars({ laps, className }: { laps: readonly number[]; className?: string }) {
  const step = WIDTH / Math.max(laps.length, 5)
  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className={className} aria-hidden>
      {lapHeights(laps).map((height, index) => (
        <rect
          key={index}
          x={index * step}
          y={HEIGHT * (1 - height)}
          width={step * 0.82}
          height={HEIGHT * height}
          rx={Math.min(2, step * 0.3)}
          fill="var(--sport)"
          opacity={height === 1 ? 1 : 0.6}
        />
      ))}
    </svg>
  )
}

function Live({ draft, seconds }: LiveProps) {
  const laps = splitDurations(activityMarks(draft.events, LAP))
  const last = laps.at(-1)
  return (
    <>
      <LiveDuration seconds={seconds} />
      <div className="flex min-h-[150px] flex-col justify-end gap-3 text-center">
        {last ? <LapBars laps={laps} className="w-full" /> : null}
        <p className="text-sm text-text2">
          {last
            ? `Tour ${laps.length} en ${formatClock(last)}`
            : 'Marque un tour à chaque kilomètre, longueur ou passage.'}
        </p>
      </div>
    </>
  )
}

function LiveAction({ mark, paused }: LiveProps) {
  return (
    <LiveActionButton disabled={paused} onClick={() => mark(LAP)}>
      Tour
    </LiveActionButton>
  )
}

function Fields({ fields, onChange }: FieldsProps) {
  const value = typeof fields.kilometers === 'string' ? fields.kilometers : ''
  const error = distanceFieldsError(fields)
  return (
    <div className="space-y-2">
      <label htmlFor="activity-distance" className="block text-base font-bold">
        Distance <span className="text-sm font-normal text-text2">(facultatif)</span>
      </label>
      <div className="flex items-center gap-3">
        <Input
          id="activity-distance"
          inputMode="decimal"
          autoComplete="off"
          placeholder="8,2"
          value={value}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'activity-distance-error' : undefined}
          onChange={(event) => onChange({ kilometers: event.target.value })}
        />
        <span className="font-semibold">km</span>
      </div>
      {error ? (
        <p id="activity-distance-error" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}

function Imprint({ activity, size }: { activity: ActivityView; size: number }) {
  const laps = lapDurations(activity)
  return (
    <div style={{ width: size }}>
      <LapBars laps={laps.length > 1 ? laps : PLAIN_LAPS} className="w-full" />
    </div>
  )
}

function Recap({ activity }: RecapProps) {
  const laps = lapDurations(activity)
  if (laps.length === 0) return null
  const best = Math.min(...laps)
  return (
    <RecapCard title="Tes tours">
      <LapBars laps={laps} className="w-full" />
      <ol className="mt-3 divide-y divide-line">
        {laps.map((lap, index) => (
          <li key={index} className="flex min-h-11 items-center justify-between text-sm">
            <span className="text-text2">Tour {index + 1}</span>
            <span className="font-bold">
              {formatClock(lap)}
              {laps.length > 1 && lap === best ? ', le plus rapide' : ''}
            </span>
          </li>
        ))}
      </ol>
    </RecapCard>
  )
}

export const distanceFormat: ActivityFormatDefinition = {
  format: 'distance',
  color: 'var(--prot)',
  Live,
  LiveAction,
  Fields,
  fieldsError: distanceFieldsError,
  Imprint,
  Recap,
  buildResult: buildDistanceResult,
  summary: distanceSummary,
  stats: (activity) => {
    const pace = paceSeconds(activity.moving_seconds, activity.distance_m)
    return activity.distance_m
      ? [
          { label: 'Distance', value: formatKilometers(activity.distance_m) },
          ...(pace ? [{ label: 'Allure /km', value: formatClock(pace) }] : []),
        ]
      : []
  },
}
