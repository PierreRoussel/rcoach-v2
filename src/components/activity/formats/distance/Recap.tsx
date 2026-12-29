import { lazy, Suspense } from 'react'

import type { RecapProps } from '@/components/activity/formats/contract'
import { LapBars, PlanBars } from '@/components/activity/formats/distance/bars'
import { comparable, compareRates, longestNote, regularity, sessionEfforts } from '@/components/activity/formats/distance/insights'
import { formatDistance, formatLength, readDetails, repeatLabel } from '@/components/activity/formats/distance/logic'
import { distanceProfile } from '@/components/activity/formats/distance/profile'
import { TRACK_ELSEWHERE } from '@/components/activity/formats/distance/track-text'
import { RecapCard } from '@/components/activity/parts'
import { formatClock } from '@/lib/activity/format'
import { formatWorkoutDateTime } from '@/lib/stats/workout-metrics'

const TrackCard =
  import.meta.env.MODE === 'android' ? lazy(() => import('@/components/activity/formats/distance/TrackCard')) : null

/** Au-delà, la liste des tours n'apprend plus rien : les barres suffisent. */
const MAX_LISTED = 15

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3 text-sm">
      <dt className="text-text2">{label}</dt>
      <dd className="text-right font-bold">{value}</dd>
    </div>
  )
}

const ROWS = 'mt-3 divide-y divide-line'

function TimeRows({ name, times }: { name: string; times: readonly number[] }) {
  if (times.length > MAX_LISTED) return null
  const best = Math.min(...times)
  const hasBest = times.length > 1 && times.some((time) => time !== best)
  return (
    <dl className={ROWS}>
      {times.map((time, index) => (
        <Row
          key={index}
          label={`${name} ${index + 1}`}
          value={`${formatClock(time)}${hasBest && time === best ? ', le plus rapide' : ''}`}
        />
      ))}
    </dl>
  )
}

export default function Recap({ activity, previous }: RecapProps) {
  const profile = distanceProfile(activity.sport_key)
  const { laps, lapM, steps, goal, climbM, gps, track } = readDetails(activity)
  const measured = steps.flatMap(({ kind, m, s }) => (kind === 'fast' && m ? [s] : []))
  const pace = regularity(laps, lapM, profile)
  const efforts = sessionEfforts(activity, previous, profile)
  const other = comparable(activity, previous)
  const comparison = other ? compareRates(activity, other, profile) : null
  const longest = longestNote(activity, previous, profile)
  const goalText = goal?.m
    ? { target: formatDistance(goal.m, profile), reached: (activity.distance_m ?? 0) >= goal.m }
    : goal?.s
      ? { target: formatClock(goal.s), reached: activity.moving_seconds >= goal.s }
      : null

  return (
    <>
      {track && TrackCard ? (
        <Suspense fallback={null}>
          <TrackCard key={track} id={track} activity={activity} />
        </Suspense>
      ) : track ? (
        <p className="text-center text-sm text-text2">{TRACK_ELSEWHERE}</p>
      ) : null}

      {steps.length > 0 ? (
        <RecapCard title={repeatLabel(steps) ?? 'Ton fractionné'}>
          {measured.length > 1 ? (
            <LapBars laps={measured} />
          ) : (
            <PlanBars steps={steps.map(({ kind, s }) => ({ kind, seconds: s }))} done={steps.length} className="w-full" />
          )}
          {measured.length > 0 ? <TimeRows name="Vite" times={measured} /> : null}
        </RecapCard>
      ) : null}

      {laps.length > 0 ? (
        <RecapCard title={gps ? 'Tes kilomètres' : lapM ? `Tes tours de ${formatLength(lapM)}` : 'Tes tours'}>
          <LapBars laps={laps} />
          {pace ? <p className="mt-3 text-sm text-text2">{pace}</p> : null}
          <TimeRows name={gps ? 'Km' : 'Tour'} times={laps} />
        </RecapCard>
      ) : null}

      {goalText || climbM ? (
        <section className="rounded-[20px] bg-surface px-5 py-2">
          <dl className="divide-y divide-line">
            {goalText ? <Row label="Objectif" value={`${goalText.target}${goalText.reached ? ', atteint' : ''}`} /> : null}
            {climbM ? <Row label="Dénivelé positif" value={`${climbM.toLocaleString('fr-FR')} m`} /> : null}
          </dl>
        </section>
      ) : null}

      {comparison && other?.distance_m ? (
        <RecapCard title={comparison}>
          <p className="text-sm text-text2">
            Par rapport à {formatDistance(other.distance_m, profile)}
            {other.workout?.started_at ? `, ${formatWorkoutDateTime(other.workout.started_at).toLowerCase()}` : ''}.
          </p>
        </RecapCard>
      ) : null}

      {efforts.length > 0 || longest ? (
        <RecapCard title="Tes meilleurs temps du jour">
          {longest ? <p className="text-sm text-text2">{longest}</p> : null}
          <dl className={ROWS}>
            {efforts.map(({ meters, seconds, isBest }) => (
              <Row
                key={meters}
                label={formatLength(meters)}
                value={`${formatClock(seconds)}${isBest ? ', ton meilleur récent' : ''}`}
              />
            ))}
          </dl>
        </RecapCard>
      ) : null}
    </>
  )
}
