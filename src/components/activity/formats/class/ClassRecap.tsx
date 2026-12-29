import type { ReactNode } from 'react'

import { Flower } from '@/components/activity/formats/class/Flower'
import {
  classInfo,
  leastWorkedZone,
  levelWord,
  recentClasses,
  ZONES,
} from '@/components/activity/formats/class/logic'
import type { RecapProps } from '@/components/activity/formats/contract'
import { RecapCard } from '@/components/activity/parts'
import { formatClock } from '@/lib/activity/format'

function Rows({ rows }: { rows: Array<{ label: string; value: ReactNode }> }) {
  return (
    <dl className="divide-y divide-line">
      {rows.map(({ label, value }, index) => (
        <div key={index} className="flex min-h-11 items-center justify-between gap-4 py-2 text-sm">
          <dt className="min-w-0 text-text2 [overflow-wrap:anywhere]">{label}</dt>
          <dd className="min-w-0 text-right font-bold [overflow-wrap:anywhere]">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** En tête du récap : la fleur à la place de l'anneau d'effort. */
export function ClassHeadline({ activity }: RecapProps) {
  return (
    <div className="size-[230px]">
      <Flower zones={classInfo(activity).zones} seconds={activity.moving_seconds} />
    </div>
  )
}

export function ClassRecap({ activity, previous }: RecapProps) {
  const info = classInfo(activity)
  const zones = ZONES.filter(({ key }) => info.zones[key]).sort(
    (left, right) => (info.zones[right.key] ?? 0) - (info.zones[left.key] ?? 0),
  )
  const details = [
    { label: 'Prof', value: info.teacher },
    { label: 'Lieu', value: info.place },
    { label: 'Ressorts', value: info.springs },
  ].filter(({ value }) => value)
  const recent = recentClasses(activity, previous)
  const least = leastWorkedZone([activity, ...previous])

  return (
    <>
      {zones.length > 0 ? (
        <RecapCard title="Ce qui a travaillé">
          <Rows rows={zones.map(({ key, label }) => ({ label, value: levelWord(info.zones[key]) }))} />
        </RecapCard>
      ) : null}

      {info.moments.length > 0 ? (
        <RecapCard title="Tes moments">
          <Rows
            rows={info.moments.map(({ t, label }, index) => ({
              label: label ?? `Moment ${index + 1}`,
              value: formatClock(t),
            }))}
          />
        </RecapCard>
      ) : null}

      {details.length > 0 || info.note ? (
        <RecapCard title="Le cours">
          {details.length > 0 ? <Rows rows={details} /> : null}
          {info.note ? <p className="mt-2 whitespace-pre-line text-sm [overflow-wrap:anywhere]">{info.note}</p> : null}
        </RecapCard>
      ) : null}

      {recent > 1 || least ? (
        <RecapCard title="Ta régularité">
          {recent > 1 ? (
            <p className="text-sm text-text2">
              {/* 20 séances précédentes sont lues au plus. */}
              <span className="block text-[28px] font-bold leading-tight text-foreground">
                {recent} cours{recent > 20 ? ' ou plus' : ''}
              </span>
              sur 30 jours
            </p>
          ) : null}
          {least ? <p className="mt-3 text-sm">{least.few} le moins travaillé sur tes derniers cours.</p> : null}
        </RecapCard>
      ) : null}
    </>
  )
}
