import { type ComponentType, lazy, Suspense } from 'react'

import type { ActivityFormatDefinition } from '@/components/activity/formats/contract'
import { LapBars, PlanBars } from '@/components/activity/formats/distance/bars'
import {
  buildDistanceResult,
  climbError,
  distanceError,
  distanceSummary,
  formatDistance,
  formatRate,
  rateLabel,
  rateValue,
  readDetails,
} from '@/components/activity/formats/distance/logic'
import { distanceProfile } from '@/components/activity/formats/distance/profile'
import { defaultDistanceSetup } from '@/components/activity/formats/distance/setup'
import { gpsMode } from '@/lib/activity/gps/result'
import type { ActivityView } from '@/lib/activity/types'

/** Barres neutres quand aucun tour n'a été marqué. */
const PLAIN_LAPS = [6, 5, 5, 4, 4, 3]

/** Écrans chargés à l'ouverture : l'historique n'a besoin que de l'empreinte et du résumé. */
function part<P extends object>(load: () => Promise<{ default: ComponentType<P> }>): ComponentType<P> {
  const Part = lazy(load) as unknown as ComponentType<P>
  return function DistancePart(props: P) {
    return (
      <Suspense fallback={null}>
        <Part {...props} />
      </Suspense>
    )
  }
}

function Imprint({ activity, size }: { activity: ActivityView; size: number }) {
  const { laps, steps } = readDetails(activity)
  return (
    <div style={{ width: size }}>
      {steps.length > 1 ? (
        <PlanBars steps={steps.map(({ kind, s }) => ({ kind, seconds: s }))} done={steps.length} className="w-full" />
      ) : (
        <LapBars laps={laps.length > 1 ? laps : PLAIN_LAPS} />
      )}
    </div>
  )
}

export const distanceFormat: ActivityFormatDefinition = {
  format: 'distance',
  color: 'var(--prot)',
  Setup: part(() => import('@/components/activity/formats/distance/Setup')),
  defaultSetup: defaultDistanceSetup,
  Live: part(() => import('@/components/activity/formats/distance/Live')),
  LiveAction: part(() =>
    import('@/components/activity/formats/distance/Live').then(({ LiveAction }) => ({ default: LiveAction })),
  ),
  pauseIsMain: (draft) => gpsMode(draft) !== 'none' && draft.setup?.mode !== 'intervals',
  Fields: part(() => import('@/components/activity/formats/distance/Fields')),
  fieldsError: (fields, { sportKey }) => {
    const profile = distanceProfile(sportKey)
    return distanceError(fields, profile) ?? (profile.climb ? climbError(fields) : null)
  },
  Imprint,
  Recap: part(() => import('@/components/activity/formats/distance/Recap')),
  buildResult: buildDistanceResult,
  summary: distanceSummary,
  stats: (activity) => {
    const profile = distanceProfile(activity.sport_key)
    const rate = rateValue(activity.moving_seconds, activity.distance_m, profile)
    return activity.distance_m && rate !== null
      ? [
          { label: 'Distance', value: formatDistance(activity.distance_m, profile) },
          { label: rateLabel(profile), value: formatRate(rate, profile) },
        ]
      : []
  },
}
