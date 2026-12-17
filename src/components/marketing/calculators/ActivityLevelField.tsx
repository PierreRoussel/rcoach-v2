import { FieldError } from '@/components/ui/field-error'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  ACTIVITY_LEVEL_DESCRIPTIONS_FR,
  ACTIVITY_LEVEL_LABELS_FR,
  ACTIVITY_LEVELS,
} from '@/lib/marketing/calculators'
import type { ActivityLevel } from '@/lib/nutrition/types'
import { fieldErrorProps } from '@/lib/ui/field-error'

type ActivityLevelFieldProps = {
  value: ActivityLevel
  onChange: (value: ActivityLevel) => void
  error?: string
  id?: string
}

export function ActivityLevelField({ value, onChange, error, id = 'calc-activity' }: ActivityLevelFieldProps) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>Niveau d’activité</Label>
      <Select value={value} onValueChange={(next) => onChange(next as ActivityLevel)}>
        <SelectTrigger id={id} className="h-[52px] w-full" {...fieldErrorProps(id, error)}>
          <SelectValue placeholder="Choisir" />
        </SelectTrigger>
        <SelectContent>
          {ACTIVITY_LEVELS.map((level) => (
            <SelectItem key={level} value={level}>
              {ACTIVITY_LEVEL_LABELS_FR[level]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-xs text-text3">{ACTIVITY_LEVEL_DESCRIPTIONS_FR[value]}</p>
      <FieldError fieldId={id}>{error}</FieldError>
    </div>
  )
}