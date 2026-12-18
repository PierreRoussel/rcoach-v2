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
  DEFAULT_MACRO_DISTRIBUTION,
  DEFAULT_MEAL_DISTRIBUTION,
} from '@/components/nutrition/distribution-defaults'
import {
  MealDistributionSliders,
  type MealDistributionKey,
} from '@/components/nutrition/MealDistributionSliders'
import {
  MacroDistributionSliders,
  type MacroDistributionKey,
} from '@/components/nutrition/MacroDistributionSliders'
import { useInsertWeightEntry } from '@/hooks/useWeightEntries'
import { useUpsertNutritionSettings } from '@/hooks/useNutritionSettings'
import { useUpsertUserMeasurements } from '@/hooks/useUserMeasurements'
import { adjustLinkedPercentages } from '@/lib/nutrition/linked-percentages'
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
  const upsert = useUpsertNutritionSettings()
  const upsertMeasurements = useUpsertUserMeasurements()
  const insertWeightEntry = useInsertWeightEntry()
  const [step, setStep] = useState(0)
  const [sex, setSex] = useState<NutritionSex>('male')
  const [age, setAge] = useState('30')
  const [heightCm, setHeightCm] = useState('175')
  const [weightKg, setWeightKg] = useState('75')
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>('moderate')
  const [dailyCalories, setDailyCalories] = useState('2200')
  const [macroDistribution, setMacroDistribution] = useState(DEFAULT_MACRO_DISTRIBUTION)
  const [mealDistribution, setMealDistribution] = useState(DEFAULT_MEAL_DISTRIBUTION)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setStep(0)
      setError(null)
    }
  }, [open])

  useEffect(() => {
    if (!open) {
      return
    }

    const tdee = calculateTdee({
      sex,
      age: Number(age) || 30,
      heightCm: Number(heightCm) || 175,
      weightKg: Number(weightKg) || 75,
      activityLevel,
      goal: GOAL_FOR_TDEE,
    })

    setDailyCalories(String(tdee.dailyTarget))
  }, [open, sex, age, heightCm, weightKg, activityLevel])

  async function handleFinish() {
    setError(null)

    const tdee = calculateTdee({
      sex,
      age: Number(age),
      heightCm: Number(heightCm),
      weightKg: Number(weightKg),
      activityLevel,
      goal: GOAL_FOR_TDEE,
    })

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
        age: Number(age),
        height_cm: Number(heightCm),
      })
      await upsert.mutateAsync(payload)
      await insertWeightEntry.mutateAsync({
        weight_kg: Number(weightKg),
        source: 'manual',
      })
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
              <Select value={sex} onValueChange={(value) => setSex(value as NutritionSex)}>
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
                <Input value={age} onChange={(event) => setAge(event.target.value)} inputMode="numeric" />
              </div>
              <div className="space-y-2">
                <Label>Taille (cm)</Label>
                <Input value={heightCm} onChange={(event) => setHeightCm(event.target.value)} inputMode="decimal" />
              </div>
              <div className="space-y-2">
                <Label>Poids (kg)</Label>
                <Input value={weightKg} onChange={(event) => setWeightKg(event.target.value)} inputMode="decimal" />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Activité</Label>
              <Select
                value={activityLevel}
                onValueChange={(value) => setActivityLevel(value as ActivityLevel)}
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
              <Input value={dailyCalories} onChange={(event) => setDailyCalories(event.target.value)} inputMode="numeric" />
            </div>
            <CalorieTargetHealthNotice
              calories={Number(dailyCalories)}
              tdee={
                calculateTdee({
                  sex,
                  age: Number(age) || 30,
                  heightCm: Number(heightCm) || 175,
                  weightKg: Number(weightKg) || 75,
                  activityLevel,
                  goal: GOAL_FOR_TDEE,
                }).tdee
              }
              weightKg={Number(weightKg)}
              sex={sex}
            />
          </div>
        ) : null}

        {step === 1 ? (
          <MacroDistributionSliders
            values={macroDistribution}
            dailyCalories={Number(dailyCalories) || 0}
            onChange={(key, value) => {
              setMacroDistribution((current) =>
                adjustLinkedPercentages(current, key as MacroDistributionKey, value),
              )
            }}
          />
        ) : null}

        {step === 2 ? (
          <MealDistributionSliders
            values={mealDistribution}
            dailyCalories={Number(dailyCalories) || 0}
            onChange={(key, value) => {
              setMealDistribution((current) =>
                adjustLinkedPercentages(current, key as MealDistributionKey, value),
              )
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
