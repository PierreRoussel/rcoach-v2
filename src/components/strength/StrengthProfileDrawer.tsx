import { useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { useUpsertUserMeasurements, useUserMeasurements } from '@/hooks/useUserMeasurements'
import { useInsertWeightEntry, useWeightEntries } from '@/hooks/useWeightEntries'
import { getLatestWeightKg } from '@/lib/measurements/current-weight'
import {
  MAX_BODYWEIGHT_KG,
  measurementsWithSex,
  MIN_BODYWEIGHT_KG,
  parseBodyweightKg,
} from '@/lib/strength/strength-profile'
import type { StrengthSex } from '@/lib/strength/strength-reference'
import { describeActionError } from '@/lib/ui/query-error'

/** `missing` : seulement ce qui manque ; `edit` : les deux ; `weight` : nouvelle pesée. */
export type StrengthProfileMode = 'missing' | 'edit' | 'weight'

type StrengthProfileDrawerProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode: StrengthProfileMode
}

export function StrengthProfileDrawer({ open, onOpenChange, mode }: StrengthProfileDrawerProps) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent data-testid="strength-profile-drawer">
        <DrawerHeader className="text-left">
          <DrawerTitle className="font-bold">Mes repères de force</DrawerTitle>
          <DrawerDescription>
            Sert à choisir les bons repères. N’apparaît jamais sur l’image partagée.
          </DrawerDescription>
        </DrawerHeader>
        <StrengthProfileForm mode={mode} onDone={() => onOpenChange(false)} />
      </DrawerContent>
    </Drawer>
  )
}

function formatInput(value: number | null) {
  return value == null ? '' : String(value).replace('.', ',')
}

/** Monté à l'ouverture : les champs partent des valeurs enregistrées à ce moment-là. */
function StrengthProfileForm({ mode, onDone }: { mode: StrengthProfileMode; onDone: () => void }) {
  const measurements = useUserMeasurements()
  const weighIns = useWeightEntries()
  const upsertMeasurements = useUpsertUserMeasurements()
  const insertWeight = useInsertWeightEntry()

  // Valeurs déjà en base ; mises à jour après chaque écriture réussie, pour ne renvoyer que
  // celle qui a échoué.
  const [savedSex, setSavedSex] = useState<StrengthSex | null>(measurements.data?.sex ?? null)
  const [savedWeightKg, setSavedWeightKg] = useState(() => getLatestWeightKg(weighIns.data))
  const [showSex] = useState(mode === 'edit' || (mode === 'missing' && savedSex == null))
  const [showWeight] = useState(mode !== 'missing' || savedWeightKg == null)
  const [sex, setSex] = useState<StrengthSex | null>(savedSex)
  const [weight, setWeight] = useState(formatInput(savedWeightKg))
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSave() {
    const weightKg = showWeight ? parseBodyweightKg(weight) : null
    if (showSex && !sex) {
      setError('Choisissez un tableau de référence.')
      return
    }
    if (showWeight && weightKg == null) {
      setError(`Indiquez un poids entre ${MIN_BODYWEIGHT_KG} et ${MAX_BODYWEIGHT_KG} kg.`)
      return
    }
    if (!navigator.onLine) {
      setError('Vous êtes hors ligne. Réessayez une fois la connexion rétablie.')
      return
    }

    setError(null)
    setIsSaving(true)
    try {
      if (showSex && sex && sex !== savedSex) {
        // Relecture obligatoire : l'enregistrement réécrit aussi âge, taille et tour de taille.
        const latest = await measurements.refetch()
        if (!latest.isSuccess) {
          setError('Vos mensurations n’ont pas pu être lues. Rien n’a été enregistré, réessayez.')
          return
        }
        await upsertMeasurements.mutateAsync(measurementsWithSex(latest.data, sex))
        setSavedSex(sex)
      }
      // « Mettre à jour » enregistre une nouvelle pesée même si le poids n'a pas changé.
      if (weightKg != null && (mode === 'weight' || weightKg !== savedWeightKg)) {
        await insertWeight.mutateAsync({ weight_kg: weightKg, source: 'manual' })
        setSavedWeightKg(weightKg)
      }
      onDone()
    } catch (saveError) {
      setError(describeActionError(saveError, 'Enregistrement impossible. Réessayez.'))
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <form
      noValidate
      className="mx-auto flex min-h-0 w-full max-w-lg flex-col overflow-y-auto"
      onSubmit={(event) => {
        event.preventDefault()
        void handleSave()
      }}
    >
      <div className="space-y-5 px-4">
        {showSex ? (
          <div className="space-y-2">
            <p id="strength-reference-label" className="text-sm font-semibold">
              Tableau de référence
            </p>
            <RadioGroup
              aria-labelledby="strength-reference-label"
              className="grid-cols-2"
              value={sex ?? ''}
              onValueChange={(value) => setSex(value as StrengthSex)}
            >
              {(
                [
                  ['female', 'Femmes'],
                  ['male', 'Hommes'],
                ] as const
              ).map(([value, label]) => (
                <Label
                  key={value}
                  htmlFor={`strength-reference-${value}`}
                  className="flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl bg-surface2 px-4 text-sm font-semibold"
                >
                  <RadioGroupItem id={`strength-reference-${value}`} value={value} />
                  {label}
                </Label>
              ))}
            </RadioGroup>
          </div>
        ) : null}

        {showWeight ? (
          <div className="space-y-2">
            <Label htmlFor="strength-bodyweight">Poids actuel (kg)</Label>
            <Input
              id="strength-bodyweight"
              value={weight}
              inputMode="decimal"
              autoComplete="off"
              aria-describedby="strength-bodyweight-help"
              onChange={(event) => setWeight(event.target.value)}
            />
            <p id="strength-bodyweight-help" className="text-xs text-text2">
              Ajouté à votre suivi de poids. Chaque série est comparée avec la pesée la plus proche
              de sa date.
            </p>
          </div>
        ) : null}

        {error ? <FeedbackMessage variant="error">{error}</FeedbackMessage> : null}
      </div>
      <DrawerFooter>
        <Button type="submit" variant="pill" disabled={isSaving}>
          {isSaving ? 'Enregistrement…' : 'Enregistrer'}
        </Button>
      </DrawerFooter>
    </form>
  )
}
