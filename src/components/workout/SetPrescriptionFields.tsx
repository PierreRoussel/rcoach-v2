import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import {
  DISTANCE_M_RANGE,
  normalizeTempoInput,
  parseOptionalNumber,
  PERCENT_1RM_RANGE,
  REPS_MAX_RANGE,
  validateSetPrescription,
  type SetPrescription,
} from '@/lib/workout/set-prescription'

type SetPrescriptionFieldsProps = {
  idPrefix: string
  setLabel: string
  value: SetPrescription & { reps?: number | null }
  onChange: (patch: SetPrescription) => void
}

/** Champs avancés d'une série de modèle (fourchette, tempo, %1RM, AMRAP, distance). */
export function SetPrescriptionFields({
  idPrefix,
  setLabel,
  value,
  onChange,
}: SetPrescriptionFieldsProps) {
  const errors = validateSetPrescription(value)
  const inputClass = 'h-9 px-2 text-center text-sm font-data'

  function numberField(
    key: 'repsMax' | 'targetPercent1rm' | 'distanceM',
    label: string,
    range: { min: number; max: number },
    step: string,
  ) {
    const id = `${idPrefix}-${key}`
    const error = errors[key]
    return (
      <div className="space-y-1">
        <Label htmlFor={id} className="text-xs text-text2">
          {label}
        </Label>
        <Input
          id={id}
          type="number"
          inputMode={step === '1' ? 'numeric' : 'decimal'}
          min={range.min}
          max={range.max}
          step={step}
          placeholder="—"
          value={value[key] ?? ''}
          aria-invalid={Boolean(error)}
          aria-label={`${label} ${setLabel}`}
          onChange={(event) =>
            onChange({ [key]: parseOptionalNumber(event.target.value) })
          }
          className={inputClass}
        />
        {error ? <p className="text-[11px] text-destructive">{error}</p> : null}
      </div>
    )
  }

  return (
    <div className="grid grid-cols-2 gap-2 rounded-xl bg-surface2 p-2.5">
      {numberField('repsMax', 'Reps max', REPS_MAX_RANGE, '1')}
      <div className="space-y-1">
        <Label htmlFor={`${idPrefix}-tempo`} className="text-xs text-text2">
          Tempo
        </Label>
        <Input
          id={`${idPrefix}-tempo`}
          inputMode="text"
          autoCapitalize="characters"
          maxLength={7}
          placeholder="3010"
          value={value.tempo ?? ''}
          aria-invalid={Boolean(errors.tempo)}
          aria-label={`Tempo ${setLabel}`}
          onChange={(event) => {
            const tempo = normalizeTempoInput(event.target.value)
            onChange({ tempo: tempo === '' ? null : tempo })
          }}
          className={inputClass}
        />
        {errors.tempo ? (
          <p className="text-[11px] text-destructive">{errors.tempo}</p>
        ) : null}
      </div>
      {numberField('targetPercent1rm', '% 1RM', PERCENT_1RM_RANGE, '0.5')}
      {numberField('distanceM', 'Distance (m)', DISTANCE_M_RANGE, '1')}
      <div className="col-span-2 flex items-center justify-between gap-2 pt-1">
        <Label htmlFor={`${idPrefix}-amrap`} className="text-sm text-text2">
          AMRAP (max de reps)
        </Label>
        <Switch
          id={`${idPrefix}-amrap`}
          checked={Boolean(value.isAmrap)}
          aria-label={`AMRAP ${setLabel}`}
          onCheckedChange={(checked) => onChange({ isAmrap: checked })}
        />
      </div>
    </div>
  )
}
