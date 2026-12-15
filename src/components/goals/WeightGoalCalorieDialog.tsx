import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'

type WeightGoalCalorieDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentCalories: number
  suggestedCalories: number
  goalLabel: string
  isSaving: boolean
  onAccept: () => void
  onDecline: () => void
}

export function WeightGoalCalorieDialog({
  open,
  onOpenChange,
  currentCalories,
  suggestedCalories,
  goalLabel,
  isSaving,
  onAccept,
  onDecline,
}: WeightGoalCalorieDialogProps) {
  const delta = suggestedCalories - currentCalories
  const deltaLabel =
    delta > 0 ? `+${delta}` : `${delta}`

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl">
        <DialogHeader>
          <DialogTitle className="font-display font-black">
            Ajuster vos calories ?
          </DialogTitle>
          <DialogDescription>
            Votre objectif de {goalLabel.toLowerCase()} suggère une mise à jour
            de votre apport calorique quotidien.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-[20px] bg-surface2 p-4 text-sm">
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground">Actuellement</span>
            <span className="font-semibold">{currentCalories} kcal/j</span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-3">
            <span className="text-muted-foreground">Suggestion</span>
            <span className="font-semibold text-brand-accent">
              {suggestedCalories} kcal/j ({deltaLabel})
            </span>
          </div>
        </div>

        <DialogFooter className="flex-col gap-2 sm:flex-col sm:justify-stretch">
          <Button
            type="button"
            variant="pill"
            disabled={isSaving}
            onClick={onAccept}
          >
            Appliquer la suggestion
          </Button>
          <Button
            type="button"
            variant="tonal"
            disabled={isSaving}
            onClick={onDecline}
          >
            Garder mes calories
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
