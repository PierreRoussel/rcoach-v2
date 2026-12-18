import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { NutritionWizardFormState } from '@/components/goals/nutrition-wizard-state'
import {
  MealDistributionSliders,
  type MealDistributionKey,
} from '@/components/nutrition/MealDistributionSliders'
import {
  MacroDistributionSliders,
  type MacroDistributionKey,
} from '@/components/nutrition/MacroDistributionSliders'
import type { ActivityLevel, NutritionSex } from '@/lib/nutrition/types'

const NUTRITION_ACTIVITY_LABELS: Record<ActivityLevel, string> = {
  sedentary: 'Sédentaire',
  light: 'Léger',
  moderate: 'Modéré',
  active: 'Actif',
  very_active: 'Très actif',
}

type NutritionBodyStepProps = {
  state: NutritionWizardFormState
  onChange: (patch: Partial<NutritionWizardFormState>) => void
  showBodyMetrics?: boolean
}

export function NutritionBodyStep({
  state,
  onChange,
  showBodyMetrics = true,
}: NutritionBodyStepProps) {
  return (
    <div className="space-y-4">
      {showBodyMetrics ? (
        <>
          <div className="space-y-2">
            <Label>Sexe</Label>
            <Select
              value={state.sex}
              onValueChange={(value) => onChange({ sex: value as NutritionSex })}
            >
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
              <Input
                value={state.age}
                onChange={(event) => onChange({ age: event.target.value })}
                inputMode="numeric"
              />
            </div>
            <div className="space-y-2">
              <Label>Taille (cm)</Label>
              <Input
                value={state.heightCm}
                onChange={(event) => onChange({ heightCm: event.target.value })}
                inputMode="decimal"
              />
            </div>
            <div className="space-y-2">
              <Label>Poids (kg)</Label>
              <Input
                value={state.weightKg}
                onChange={(event) => onChange({ weightKg: event.target.value })}
                inputMode="decimal"
              />
            </div>
          </div>
        </>
      ) : null}
      <div className="space-y-2">
        <Label>Activité</Label>
        <Select
          value={state.activityLevel}
          onValueChange={(value) =>
            onChange({ activityLevel: value as ActivityLevel })
          }
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(NUTRITION_ACTIVITY_LABELS).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label>Objectif calorique journalier</Label>
        <Input
          value={state.dailyCalories}
          onChange={(event) => onChange({ dailyCalories: event.target.value })}
          inputMode="numeric"
        />
      </div>
    </div>
  )
}

type NutritionMacroStepProps = {
  state: NutritionWizardFormState
  onMacroChange: (key: MacroDistributionKey, value: number) => void
}

export function NutritionMacroStep({ state, onMacroChange }: NutritionMacroStepProps) {
  return (
    <MacroDistributionSliders
      values={state.macroDistribution}
      dailyCalories={Number(state.dailyCalories) || 0}
      onChange={onMacroChange}
    />
  )
}

type NutritionMealStepProps = {
  state: NutritionWizardFormState
  onMealChange: (key: MealDistributionKey, value: number) => void
}

export function NutritionMealStep({ state, onMealChange }: NutritionMealStepProps) {
  return (
    <MealDistributionSliders
      values={state.mealDistribution}
      dailyCalories={Number(state.dailyCalories) || 0}
      onChange={onMealChange}
    />
  )
}
