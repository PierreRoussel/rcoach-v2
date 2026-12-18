import { useState } from 'react'

import {
  AnthropometricFields,
  type AnthropometricFieldValues,
} from '@/components/marketing/calculators/AnthropometricFields'
import { CalculatorResultPanel } from '@/components/marketing/calculators/CalculatorResultPanel'
import { Button } from '@/components/ui/button'
import { ESTIMATE_NOTICE_TEXT } from '@/design-system/components/estimate-notice'
import { anthropometricSchema, fieldErrorsFromZod } from '@/lib/marketing/calculators-schemas'
import {
  calculateBmi,
  calculateBodyFatPercentDeurenberg,
  formatBodyFatPercent,
} from '@/lib/nutrition/body-fat'

const DEFAULT_FIELDS: AnthropometricFieldValues = {
  sex: 'male',
  age: '30',
  heightCm: '175',
  weightKg: '75',
}

export function ImgCalculatorForm() {
  const [fields, setFields] = useState<AnthropometricFieldValues>(DEFAULT_FIELDS)
  const [errors, setErrors] = useState<Partial<Record<keyof AnthropometricFieldValues, string>>>({})
  const [result, setResult] = useState<{ img: string; bmi: string } | null>(null)

  function handleCalculate(event: React.FormEvent) {
    event.preventDefault()
    const parsed = anthropometricSchema.safeParse(fields)
    if (!parsed.success) {
      setErrors(fieldErrorsFromZod(parsed.error))
      setResult(null)
      return
    }
    setErrors({})
    const raw = calculateBodyFatPercentDeurenberg(parsed.data)
    const formatted = formatBodyFatPercent(raw)
    const bmi = calculateBmi(parsed.data.weightKg, parsed.data.heightCm)
    if (!formatted || !Number.isFinite(bmi)) {
      setResult(null)
      return
    }
    setResult({
      img: formatted,
      bmi: bmi.toFixed(1).replace('.', ','),
    })
  }

  return (
    <form className="space-y-6" onSubmit={handleCalculate} noValidate>
      <AnthropometricFields
        values={fields}
        onChange={(patch) => setFields((prev) => ({ ...prev, ...patch }))}
        errors={errors}
        idPrefix="img"
      />
      <p className="text-sm text-text2">
        Méthode Deurenberg (v1) : estimation à partir du BMI, sans tours de taille. Une version à
        mensurations (US Navy) pourra être ajoutée plus tard.
      </p>
      <Button type="submit" variant="pill" className="h-14 w-full">
        Calculer l’IMG
      </Button>
      {result ? (
        <CalculatorResultPanel
          rows={[
            {
              label: 'Masse grasse estimée (IMG)',
              value: result.img,
              hint: `${ESTIMATE_NOTICE_TEXT} Formule Deurenberg, valeur arrondie.`,
            },
            {
              label: 'Indice de masse corporelle (BMI)',
              value: result.bmi,
            },
          ]}
        />
      ) : null}
    </form>
  )
}