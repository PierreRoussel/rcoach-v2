import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { FieldError } from '@/components/ui/field-error'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { SEX_LABELS_FR } from '@/lib/marketing/calculators'
import type { NutritionSex } from '@/lib/nutrition/types'
import { fieldErrorProps } from '@/lib/ui/field-error'

export type AnthropometricFieldValues = {
  sex: NutritionSex
  age: string
  heightCm: string
  weightKg: string
}

type AnthropometricFieldsProps = {
  values: AnthropometricFieldValues
  onChange: (patch: Partial<AnthropometricFieldValues>) => void
  errors?: Partial<Record<keyof AnthropometricFieldValues, string>>
  idPrefix?: string
}

export function AnthropometricFields({
  values,
  onChange,
  errors = {},
  idPrefix = 'calc',
}: AnthropometricFieldsProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-2 sm:col-span-2">
        <Label htmlFor={`${idPrefix}-sex`}>Sexe</Label>
        <Select value={values.sex} onValueChange={(value) => onChange({ sex: value as NutritionSex })}>
          <SelectTrigger
            id={`${idPrefix}-sex`}
            className="h-[52px] w-full"
            {...fieldErrorProps(`${idPrefix}-sex`, errors.sex)}
          >
            <SelectValue placeholder="Choisir" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="male">{SEX_LABELS_FR.male}</SelectItem>
            <SelectItem value="female">{SEX_LABELS_FR.female}</SelectItem>
          </SelectContent>
        </Select>
        <FieldError fieldId={`${idPrefix}-sex`}>{errors.sex}</FieldError>
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-age`}>Âge (ans)</Label>
        <Input
          id={`${idPrefix}-age`}
          inputMode="numeric"
          autoComplete="off"
          value={values.age}
          onChange={(event) => onChange({ age: event.target.value })}
          className="h-[52px]"
          {...fieldErrorProps(`${idPrefix}-age`, errors.age)}
        />
        <FieldError fieldId={`${idPrefix}-age`}>{errors.age}</FieldError>
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-height`}>Taille (cm)</Label>
        <Input
          id={`${idPrefix}-height`}
          inputMode="decimal"
          autoComplete="off"
          value={values.heightCm}
          onChange={(event) => onChange({ heightCm: event.target.value })}
          className="h-[52px]"
          {...fieldErrorProps(`${idPrefix}-height`, errors.heightCm)}
        />
        <FieldError fieldId={`${idPrefix}-height`}>{errors.heightCm}</FieldError>
      </div>

      <div className="space-y-2 sm:col-span-2">
        <Label htmlFor={`${idPrefix}-weight`}>Poids (kg)</Label>
        <Input
          id={`${idPrefix}-weight`}
          inputMode="decimal"
          autoComplete="off"
          value={values.weightKg}
          onChange={(event) => onChange({ weightKg: event.target.value })}
          className="h-[52px]"
          {...fieldErrorProps(`${idPrefix}-weight`, errors.weightKg)}
        />
        <FieldError fieldId={`${idPrefix}-weight`}>{errors.weightKg}</FieldError>
      </div>
    </div>
  )
}