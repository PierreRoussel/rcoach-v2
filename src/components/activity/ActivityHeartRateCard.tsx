import { RecapCard } from '@/components/activity/parts'
import { type ActivityHeartRate, hardMinutes } from '@/lib/activity/heart-rate'
import { countLabel } from '@/lib/i18n/plural'

/** Courbe minute par minute ; une minute sans mesure coupe le trait. */
function curve(perMinute: readonly number[]): string {
  const measured = perMinute.filter(Boolean)
  const low = Math.min(...measured) - 5
  const span = Math.max(...measured) + 5 - low
  let pen = 'M'
  return perMinute
    .map((bpm, index) => {
      if (!bpm) {
        pen = 'M'
        return ''
      }
      const x = perMinute.length > 1 ? (index / (perMinute.length - 1)) * 300 : 150
      const point = `${pen}${x.toFixed(1)} ${(80 - ((bpm - low) / span) * 80).toFixed(1)}h.1`
      pen = 'L'
      return point
    })
    .join('')
}

export function ActivityHeartRateCard({ heartRate }: { heartRate: ActivityHeartRate }) {
  const hard = hardMinutes(heartRate)
  return (
    <RecapCard title="Ton cardio">
      <dl className="flex gap-8">
        {([['Moyenne', heartRate.avg], ['Maximum', heartRate.max]] as const).map(([label, bpm]) => (
          <div key={label}>
            <dt className="text-sm text-text2">{label}</dt>
            <dd className="text-xl font-bold">{bpm} bpm</dd>
          </div>
        ))}
      </dl>
      {heartRate.perMinute.some(Boolean) ? (
        <svg viewBox="-3 -3 306 86" className="mt-4 block w-full" aria-hidden>
          <path d={curve(heartRate.perMinute)} fill="none" stroke="var(--sport)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : null}
      {hard > 0 ? (
        <p className="mt-3 text-sm text-text2">{countLabel(hard, 'minute')} à 80 % ou plus de ton maximum.</p>
      ) : null}
    </RecapCard>
  )
}
