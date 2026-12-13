import { useState } from 'react'

import {
  AnthropometricFields,
  type AnthropometricFieldValues,
} from '@/components/marketing/calculators/AnthropometricFields'
import { CalculatorResultPanel } from '@/components/marketing/calculators/CalculatorResultPanel'
import { Button } from '@/components/ui/button'
import { computeBmrRounded } from '@/lib/marketing/calculators'
import {
  anthropometricSchema,
  fieldErrorsFromZod,
} from '@/lib/marketing/calculators-schemas'

const DEFAULT_FIELDS: AnthropometricFieldValues = {
  sex: 'male',
  age: '30',
  heightCm: '175',
  weightKg: '75',
}

export function BmrCalculatorForm() {
  const [fields, setFields] = useState<AnthropometricFieldValues>(DEFAULT_FIELDS)
  const [errors, setErrors] = useState<Partial<Record<keyof AnthropometricFieldValues, string>>>({})
  const [bmr, setBmr] = useState<number | null>(null)

  function handleCalculate(event: React.FormEvent) {
    event.preventDefault()
    const parsed = anthropometricSchema.safeParse(fields)
    if (!parsed.success) {
      setErrors(fieldErrorsFromZod(parsed.error))
      setBmr(null)
      return
    }
    setErrors({})
    setBmr(computeBmrRounded(parsed.data))
  }

  return (
    <form className="space-y-6" onSubmit={handleCalculate} noValidate>
      <AnthropometricFields
        values={fields}
        onChange={(patch) => setFields((prev) => ({ ...prev, ...patch }))}
        errors={errors}
        idPrefix="bmr"
      />
      <Button type="submit" variant="pill" className="h-14 w-full">
        Calculer le BMR
      </Button>
      {bmr !== null ? (
        <CalculatorResultPanel
          rows={[
            {
              label: 'Métabolisme de base (BMR)',
              value: `${bmr} kcal/jour`,
              hint: 'Formule Mifflin-St Jeor',
            },
          ]}
        />
      ) : null}
    </form>
  )
}