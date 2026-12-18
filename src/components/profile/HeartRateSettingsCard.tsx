import { useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  useHeartRateSettings,
  useUpdateHeartRateSettings,
} from '@/hooks/useHeartRateSettings'
import type { HeartRateSettings } from '@/lib/graphql/operations'
import { parseHeartRateSettingsForm } from '@/lib/workout/heart-rate-settings'
import { resolveMaxHeartRate } from '@/lib/workout/recap-metrics'
import { describeActionError } from '@/lib/ui/query-error'

const SOURCE_LABELS = {
  manual: 'saisie manuelle',
  age: '220 − âge',
  default: 'valeur par défaut',
} as const

function toFieldValue(value: number | null | undefined) {
  return value != null ? String(value) : ''
}

export function HeartRateSettingsCard() {
  const { data: settings, isLoading } = useHeartRateSettings()
  // Remonte le formulaire quand les valeurs serveur arrivent (pas de setState en effet).
  const formKey = isLoading
    ? 'loading'
    : `${settings?.birth_year ?? ''}:${settings?.max_heart_rate_override ?? ''}`

  return <HeartRateSettingsForm key={formKey} settings={settings ?? null} isLoading={isLoading} />
}

function HeartRateSettingsForm({
  settings,
  isLoading,
}: {
  settings: HeartRateSettings | null
  isLoading: boolean
}) {
  const update = useUpdateHeartRateSettings()
  const [birthYear, setBirthYear] = useState(() => toFieldValue(settings?.birth_year))
  const [manualMax, setManualMax] = useState(() =>
    toFieldValue(settings?.max_heart_rate_override),
  )
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  const resolved = resolveMaxHeartRate({
    manualMaxHeartRate: settings?.max_heart_rate_override,
    birthYear: settings?.birth_year,
  })

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setInfo(null)
    const parsed = parseHeartRateSettingsForm({ birthYear, manualMaxHeartRate: manualMax })
    if (!parsed.ok) {
      setError(parsed.error)
      return
    }
    try {
      await update.mutateAsync(parsed.value)
      setInfo('FC max enregistrée.')
    } catch (submitError) {
      setError(
        describeActionError(submitError, "Impossible d'enregistrer la FC max."),
      )
    }
  }

  return (
    <Card data-testid="heart-rate-settings">
      <CardHeader>
        <CardTitle className="text-base">Fréquence cardiaque</CardTitle>
        <CardDescription className="text-sm">
          Sert à calculer vos zones cardio dans le récap de séance.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={handleSubmit} noValidate>
          <div className="space-y-2">
            <Label htmlFor="birthYear">Année de naissance</Label>
            <Input
              id="birthYear"
              type="number"
              inputMode="numeric"
              placeholder="ex. 1990"
              value={birthYear}
              disabled={isLoading}
              onChange={(event) => setBirthYear(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="manualMaxHeartRate">FC max (bpm, optionnel)</Label>
            <Input
              id="manualMaxHeartRate"
              type="number"
              inputMode="numeric"
              placeholder="Calculée automatiquement si vide"
              value={manualMax}
              disabled={isLoading}
              onChange={(event) => setManualMax(event.target.value)}
            />
            <p className="text-xs text-text2">
              Si vous connaissez votre FC max mesurée, elle remplace le calcul 220 − âge.
            </p>
          </div>

          <p className="text-sm text-text2" data-testid="resolved-max-heart-rate">
            FC max utilisée : {resolved.maxHeartRate} bpm ({SOURCE_LABELS[resolved.source]})
          </p>

          {error ? <FormMessage>{error}</FormMessage> : null}
          {info ? (
            <p className="text-sm text-foreground" role="status">
              {info}
            </p>
          ) : null}

          <Button type="submit" variant="pill" disabled={update.isPending || isLoading}>
            {update.isPending ? 'Enregistrement…' : 'Enregistrer'}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
