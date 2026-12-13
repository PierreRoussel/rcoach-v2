import { useState } from 'react'

import { ActivityLevelField } from '@/components/marketing/calculators/ActivityLevelField'
import {
  AnthropometricFields,
  type AnthropometricFieldValues,
} from '@/components/marketing/calculators/AnthropometricFields'
import { CalculatorResultPanel } from '@/components/marketing/calculators/CalculatorResultPanel'
import { Button } from '@/components/ui/button'
import { computeMaintenanceTdee } from '@/lib/marketing/calculators'
import { dejFormSchema, fieldErrorsFromZod } from '@/lib/marketing/calculators-schemas'
import type { ActivityLevel } from '@/lib/nutrition/types'

const DEFAULT_FIELDS: AnthropometricFieldValues = {
  sex: 'male',
  age: '30',
  heightCm: '175',
  weightKg: '75',
}

export function DejCalculatorForm() {
  const [fields, setFields] = useState<AnthropometricFieldValues>(DEFAULT_FIELDS)
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>('moderate')
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof AnthropometricFieldValues | 'activityLevel', string>>
  >({})
  const [result, setResult] = useState<{ bmr: number; tdee: number } | null>(null)

  function handleCalculate(event: React.FormEvent) {
    event.preventDefault()
    const parsed = dejFormSchema.safeParse({ ...fields, activityLevel })
    if (!parsed.success) {
      setFieldErrors(fieldErrorsFromZod(parsed.error))
      setResult(null)
      return
    }
    setFieldErrors({})
    setResult(computeMaintenanceTdee(parsed.data))
  }

  return (
    <form className="space-y-6" onSubmit={handleCalculate} noValidate>
      <AnthropometricFields
        values={fields}
        onChange={(patch) => setFields((prev) => ({ ...prev, ...patch }))}
        errors={fieldErrors}
        idPrefix="dej"
      />
      <ActivityLevelField
        value={activityLevel}
        onChange={setActivityLevel}
        error={fieldErrors.activityLevel}
        id="dej-activity"
      />
      <Button type="submit" variant="pill" className="h-14 w-full">
        Calculer la DEJ
      </Button>
      {result ? (
        <CalculatorResultPanel
          rows={[
            { label: 'Métabolisme de base (BMR)', value: `${result.bmr} kcal/jour` },
            {
              label: 'Dépense énergétique journalière (DEJ)',
              value: `${result.tdee} kcal/jour`,
              hint: 'Entretien calorique estimé (sans déficit ni surplus)',
            },
          ]}
        />
      ) : null}
    </form>
  )
}