import { useEffect, useState } from 'react'

import { CalorieTargetHealthNotice } from '@/components/goals/CalorieTargetHealthNotice'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  createDefaultNutritionWizardState,
  patchMacroDistribution,
  patchMealDistribution,
  type NutritionWizardFormState,
} from '@/components/goals/nutrition-wizard-state'
import {
  MealDistributionSliders,
  type MealDistributionKey,
} from '@/components/nutrition/MealDistributionSliders'
import {
  MacroDistributionSliders,
  type MacroDistributionKey,
} from '@/components/nutrition/MacroDistributionSliders'
import { useInsertWeightEntry, useWeightEntries } from '@/hooks/useWeightEntries'
import { useUpsertNutritionSettings } from '@/hooks/useNutritionSettings'
import { useUpsertUserMeasurements, useUserMeasurements } from '@/hooks/useUserMeasurements'
import {
  clearGoalSetupDraft,
  parseMetricInput,
  readGoalSetupDraft,
  writeGoalSetupDraft,
} from '@/lib/goals/goal-setup-draft'
import { getLatestWeightKg } from '@/lib/measurements/current-weight'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { calculateTdee } from '@/lib/nutrition/tdee'
import type {
  ActivityLevel,
  NutritionSex,
  NutritionSettings,
} from '@/lib/nutrition/types'
import { describeActionError } from '@/lib/ui/query-error'

type NutritionOnboardingWizardProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCompleted: () => void
}

const ACTIVITY_LABELS: Record<ActivityLevel, string> = {
  sedentary: 'Sédentaire',
  light: 'Léger',
  moderate: 'Modéré',
  active: 'Actif',
  very_active: 'Très actif',
}

const GOAL_FOR_TDEE = 'maintain' as const

export function NutritionOnboardingWizard({
  open,
  onOpenChange,
  onCompleted,
}: NutritionOnboardingWizardProps) {
  const { user } = useAuth()
  const userId = user?.id
  const { data: measurements, isLoading: measurementsLoading } = useUserMeasurements()
  const { data: weightEntries, isLoading: entriesLoading } = useWeightEntries()
  const storedWeightKg = getLatestWeightKg(weightEntries)
  const upsert = useUpsertNutritionSettings()
  const upsertMeasurements = useUpsertUserMeasurements()
  const insertWeightEntry = useInsertWeightEntry()
  const [step, setStep] = useState(0)
  const [form, setForm] = useState<NutritionWizardFormState>(createDefaultNutritionWizardState)
  const [hydrated, setHydrated] = useState(false)
  /** Profil pour lequel `dailyCalories` a été calculé : une saisie manuelle survit tant qu'il ne change pas. */
  const [caloriesKey, setCaloriesKey] = useState<string | null>(null)
  const [draftDirty, setDraftDirty] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const { sex, age, heightCm, weightKg, activityLevel, dailyCalories, macroDistribution, mealDistribution } = form

  // Informations déjà connues (saisie en cours, sinon profil et dernière pesée) : jamais redemandées.
  useEffect(() => {
    if (!open) {
      setHydrated(false)
      return
    }
    if (hydrated || measurementsLoading || entriesLoading) {
      return
    }

    setHydrated(true)
    setStep(0)
    setError(null)
    setDraftDirty(false)

    const draft = readGoalSetupDraft(userId)
    if (draft) {
      setForm(draft.form)
      setCaloriesKey(draft.caloriesKey)
      return
    }

    const defaults = createDefaultNutritionWizardState()
    setCaloriesKey(null)
    setForm({
      ...defaults,
      sex: measurements?.sex ?? defaults.sex,
      age: measurements?.age != null ? String(measurements.age) : defaults.age,
      heightCm: measurements?.height_cm != null ? String(measurements.height_cm) : defaults.heightCm,
      weightKg: storedWeightKg != null ? String(storedWeightKg) : defaults.weightKg,
    })
  }, [open, hydrated, measurementsLoading, entriesLoading, userId, measurements, storedWeightKg])

  function updateForm(patch: Partial<NutritionWizardFormState>) {
    setDraftDirty(true)
    setForm((current) => ({ ...current, ...patch }))
  }

  const tdee = calculateTdee({
    sex,
    age: parseMetricInput(age) || 30,
    heightCm: parseMetricInput(heightCm) || 175,
    weightKg: parseMetricInput(weightKg) || 75,
    activityLevel,
    goal: GOAL_FOR_TDEE,
  })
  const currentCaloriesKey = [
    sex,
    parseMetricInput(age) || 30,
    parseMetricInput(heightCm) || 175,
    parseMetricInput(weightKg) || 75,
    activityLevel,
    GOAL_FOR_TDEE,
  ].join('|')
  const suggestedDailyCalories = String(tdee.dailyTarget)

  useEffect(() => {
    if (!open || !hydrated || caloriesKey === currentCaloriesKey) {
      return
    }

    setCaloriesKey(currentCaloriesKey)
    setForm((current) => ({ ...current, dailyCalories: suggestedDailyCalories }))
  }, [open, hydrated, caloriesKey, currentCaloriesKey, suggestedDailyCalories])

  // Brouillon partagé avec l'assistant d'objectif poids : sa cible et son étape sont conservées.
  useEffect(() => {
    if (!open || !hydrated || !draftDirty) {
      return
    }
    const draft = readGoalSetupDraft(userId)
    writeGoalSetupDraft(userId, {
      form,
      caloriesKey,
      targetWeight: draft?.targetWeight ?? '',
      goalStep: draft?.goalStep ?? 0,
    })
  }, [open, hydrated, draftDirty, userId, form, caloriesKey])

  async function handleFinish() {
    setError(null)

    const parsedAge = parseMetricInput(age)
    const parsedHeight = parseMetricInput(heightCm)
    const parsedWeight = parseMetricInput(weightKg)
    if (!(parsedAge > 0) || !(parsedHeight > 0) || !(parsedWeight > 0)) {
      setStep(0)
      setError('Indiquez un âge, une taille et un poids valides.')
      return
    }

    const payload: Partial<NutritionSettings> = {
      activity_level: activityLevel,
      calorie_adjustment: 0,
      tdee_calculated: tdee.tdee,
      daily_calorie_target: Number(dailyCalories),
      carbs_pct: macroDistribution.carbs,
      protein_pct: macroDistribution.protein,
      fat_pct: macroDistribution.fat,
      breakfast_pct: mealDistribution.breakfast,
      lunch_pct: mealDistribution.lunch,
      snack_pct: mealDistribution.snack,
      dinner_pct: mealDistribution.dinner,
      onboarded_at: new Date().toISOString(),
    }

    try {
      await upsertMeasurements.mutateAsync({
        sex,
        age: Math.trunc(parsedAge),
        height_cm: parsedHeight,
      })
      await upsert.mutateAsync(payload)
      // Poids repris tel quel de la dernière pesée : pas de doublon.
      if (parsedWeight !== storedWeightKg) {
        await insertWeightEntry.mutateAsync({ weight_kg: parsedWeight, source: 'manual' })
      }
      // Objectif poids commencé ailleurs : sa cible reste à reprendre, le reste est enregistré.
      setDraftDirty(false)
      const draft = readGoalSetupDraft(userId)
      if (draft?.targetWeight) writeGoalSetupDraft(userId, { ...draft, form, caloriesKey })
      else clearGoalSetupDraft(userId)
      onCompleted()
    } catch (finishError) {
      setError(
        describeActionError(finishError, 'Impossible de sauvegarder les objectifs.'),
      )
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Configurer votre nutrition</DialogTitle>
          <DialogDescription>
            Étape {step + 1} sur 3 — définissez vos objectifs journaliers.
          </DialogDescription>
        </DialogHeader>

        {step === 0 ? (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Sexe</Label>
              <Select value={sex} onValueChange={(value) => updateForm({ sex: value as NutritionSex })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="male">Homme</SelectItem>
                  <SelectItem value="female">Femme</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Âge</Label>
                <Input value={age} onChange={(event) => updateForm({ age: event.target.value })} inputMode="numeric" />
              </div>
              <div className="space-y-2">
                <Label>Taille (cm)</Label>
                <Input value={heightCm} onChange={(event) => updateForm({ heightCm: event.target.value })} inputMode="decimal" />
              </div>
              <div className="space-y-2">
                <Label>Poids (kg)</Label>
                <Input value={weightKg} onChange={(event) => updateForm({ weightKg: event.target.value })} inputMode="decimal" />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Activité</Label>
              <Select
                value={activityLevel}
                onValueChange={(value) => updateForm({ activityLevel: value as ActivityLevel })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(ACTIVITY_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Objectif calorique journalier</Label>
              <Input value={dailyCalories} onChange={(event) => updateForm({ dailyCalories: event.target.value })} inputMode="numeric" />
            </div>
            <CalorieTargetHealthNotice
              calories={Number(dailyCalories)}
              tdee={tdee.tdee}
              weightKg={parseMetricInput(weightKg)}
              sex={sex}
            />
          </div>
        ) : null}

        {step === 1 ? (
          <MacroDistributionSliders
            values={macroDistribution}
            dailyCalories={Number(dailyCalories) || 0}
            onChange={(key, value) => {
              updateForm({
                macroDistribution: patchMacroDistribution(macroDistribution, key as MacroDistributionKey, value),
              })
            }}
          />
        ) : null}

        {step === 2 ? (
          <MealDistributionSliders
            values={mealDistribution}
            dailyCalories={Number(dailyCalories) || 0}
            onChange={(key, value) => {
              updateForm({
                mealDistribution: patchMealDistribution(mealDistribution, key as MealDistributionKey, value),
              })
            }}
          />
        ) : null}

        {error ? <p className="text-sm text-destructive">{error}</p> : null}

        <DialogFooter className="gap-2 sm:justify-between">
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Plus tard
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={step === 0}
              onClick={() => setStep((value) => value - 1)}
            >
              Retour
            </Button>
          </div>
          {step < 2 ? (
            <Button type="button" onClick={() => setStep((value) => value + 1)}>
              Continuer
            </Button>
          ) : (
            <Button type="button" onClick={() => void handleFinish()} disabled={upsert.isPending || upsertMeasurements.isPending || insertWeightEntry.isPending}>
              Terminer
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
