import { Button } from '@/components/ui/button'
import { ADDED_FAT_OPTIONS } from '@/lib/nutrition/ai-entry/match-items'

type AiMealAddedFatQuestionProps = {
  onAnswer: (grams: number | null) => void
}

/** La matière grasse de cuisson ne se voit pas : on la demande, sans appel IA. */
export function AiMealAddedFatQuestion({ onAnswer }: AiMealAddedFatQuestionProps) {
  return (
    <div
      role="group"
      aria-labelledby="ai-meal-fat-question"
      className="rounded-xl bg-surface p-4"
      data-testid="ai-meal-fat-question"
    >
      <p id="ai-meal-fat-question" className="text-sm font-semibold text-foreground">
        Huile ou beurre ajouté ?
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" variant="soft" className="min-h-11 rounded-xl text-sm" onClick={() => onAnswer(null)}>
          Non
        </Button>
        {ADDED_FAT_OPTIONS.map((option) => (
          <Button
            key={option.grams}
            type="button"
            variant="soft"
            className="min-h-11 rounded-xl text-sm"
            onClick={() => onAnswer(option.grams)}
          >
            {option.label}
          </Button>
        ))}
      </div>
    </div>
  )
}
