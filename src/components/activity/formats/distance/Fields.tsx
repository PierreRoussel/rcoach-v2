import type { FieldsProps } from '@/components/activity/formats/contract'
import {
  climbError,
  distanceError,
  distanceValue,
  draftLaps,
  formatDistance,
  formatLength,
  formatRate,
  rateUnit,
  rateValue,
  sessionMeters,
} from '@/components/activity/formats/distance/logic'
import { distanceProfile } from '@/components/activity/formats/distance/profile'
import { gpsMode, gpsResult, type GpsResult } from '@/lib/activity/gps/result'
import { Input } from '@/components/ui/input'

function Field({
  id,
  label,
  unit,
  value,
  placeholder,
  error,
  onChange,
}: {
  id: string
  label: string
  unit: string
  value: string
  placeholder: string
  error: string | null
  onChange: (value: string) => void
}) {
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-base font-bold">
        {label} <span className="text-sm font-normal text-text2">(facultatif)</span>
      </label>
      <div className="flex items-center gap-3">
        <Input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          placeholder={placeholder}
          value={value}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(event) => onChange(event.target.value)}
        />
        <span className="font-semibold">{unit}</span>
      </div>
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}

/** Sous 50 m, l'estimation ne change pas la distance affichée de façon visible. */
const GAP_SHOWN = 50

function gpsNote({ m, gapM }: GpsResult, stopped: boolean): string {
  if (m === 0) return 'Le GPS n’a rien mesuré. Écris ta distance si tu la connais. '
  if (stopped) return 'Le GPS a été arrêté en route : complète la distance si besoin. '
  const gap = gapM >= GAP_SHOWN ? `, dont ${formatLength(Math.round(gapM / 10) * 10)} estimés sans signal` : ''
  return `Mesurée par GPS${gap}. Corrige si besoin. `
}

export default function Fields({ fields, onChange, sportKey, draft, seconds }: FieldsProps) {
  const profile = distanceProfile(sportKey)
  const fromLaps = draft ? draftLaps(draft).meters : null
  const distance =
    typeof fields.distance === 'string' ? fields.distance : fromLaps ? distanceValue(fromLaps, profile) : ''
  const gps = gpsResult(draft)
  const rate = rateValue(seconds, sessionMeters(fields, sportKey, draft), profile)
  return (
    <div className="space-y-4">
      <Field
        id="activity-distance"
        label="Distance"
        unit={profile.unit}
        placeholder={profile.unit === 'km' ? '8,2' : '1 000'}
        value={distance}
        error={distanceError(fields, profile)}
        onChange={(value) => onChange({ distance: value })}
      />
      {rate !== null || fromLaps || gps ? (
        <p className="text-sm text-text2">
          {gps ? gpsNote(gps, gpsMode(draft) === 'stopped') : fromLaps ? `Tes tours donnent ${formatDistance(fromLaps, profile)}. ` : ''}
          {rate !== null ? `En moyenne : ${formatRate(rate, profile)} ${rateUnit(profile)}.` : ''}
        </p>
      ) : null}
      {profile.climb ? (
        <Field
          id="activity-climb"
          label="Dénivelé positif"
          unit="m"
          placeholder="350"
          value={typeof fields.climb === 'string' ? fields.climb : ''}
          error={climbError(fields)}
          onChange={(value) => onChange({ climb: value })}
        />
      ) : null}
    </div>
  )
}
