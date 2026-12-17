import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer'
import { Input } from '@/components/ui/input'
import { estimateOneRepMax } from '@/lib/stats/strength-benchmarks'
import { cn } from '@/lib/utils'
import {
  BAR_OPTIONS_KG,
  DEFAULT_BAR_KG,
  formatPlateKg,
  formatPlatesPerSideLabel,
  solvePlatesPerSide,
} from '@/lib/workout/plate-calculator'
import { parseWeightInput } from '@/lib/workout/set-input-bounds'

type PlateCalculatorDrawerProps = {
  open: boolean
  /** Charge de la série à l'ouverture (préremplit la cible). */
  weightKg: number | null | undefined
  reps: number | null | undefined
  exerciseName?: string | null
  onOpenChange: (open: boolean) => void
  /** Écrit la charge cible dans la série ; ne touche pas aux reps. */
  onApply: (weightKg: number) => void
}

export function PlateCalculatorDrawer({ open, onOpenChange, ...props }: PlateCalculatorDrawerProps) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="rounded-t-3xl px-0" data-testid="plate-calculator-drawer">
        {/* Remonté à chaque ouverture : la cible repart de la charge de la série. */}
        {open ? <PlateCalculatorBody {...props} onClose={() => onOpenChange(false)} /> : null}
      </DrawerContent>
    </Drawer>
  )
}

function PlateCalculatorBody({
  weightKg,
  reps,
  exerciseName,
  onApply,
  onClose,
}: Omit<PlateCalculatorDrawerProps, 'open' | 'onOpenChange'> & {
  onClose: () => void
}) {
  const [targetText, setTargetText] = useState(() =>
    weightKg != null && weightKg > 0 ? formatPlateKg(weightKg) : '',
  )
  const [barKg, setBarKg] = useState<number>(DEFAULT_BAR_KG)

  const parsed = parseWeightInput(targetText)
  const targetKg = parsed.value != null && parsed.value > 0 ? parsed.value : null
  const solution = targetKg != null ? solvePlatesPerSide(targetKg, barKg) : null
  const oneRepMax = targetKg != null && reps != null && reps > 0 ? estimateOneRepMax(targetKg, reps) : null

  function handleApply() {
    if (targetKg == null) {
      return
    }
    onApply(targetKg)
    onClose()
  }

  return (
    <>
      <DrawerHeader className="px-4 text-left">
        <DrawerTitle className="font-display font-black">Calculateur de disques</DrawerTitle>
        <DrawerDescription>
          {exerciseName
            ? `Disques à charger de chaque côté pour ${exerciseName}.`
            : 'Disques à charger de chaque côté de la barre.'}
        </DrawerDescription>
      </DrawerHeader>

      <div className="space-y-4 px-4 pb-2">
        <div className="flex items-end gap-3">
          <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm font-semibold text-text2">
            Charge totale (kg)
            <Input
              inputMode="decimal"
              value={targetText}
              onChange={(event) => setTargetText(event.target.value)}
              className="font-data text-lg"
              aria-label="Charge totale en kg"
              data-testid="plate-calculator-target"
            />
          </label>
          <div className="flex shrink-0 flex-col gap-1.5 text-sm font-semibold text-text2">
            <span>Barre</span>
            <div className="flex gap-1" role="group" aria-label="Masse de la barre">
              {BAR_OPTIONS_KG.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={barKg === option}
                  className={cn(
                    'h-12 rounded-2xl px-3 font-data text-sm font-bold transition-colors',
                    barKg === option
                      ? 'bg-soft-primary text-soft-primary-fg shadow-[0_0_0_2px_var(--accent-ui)]'
                      : 'bg-surface2 text-text2',
                  )}
                  onClick={() => setBarKg(option)}
                >
                  {option} kg
                </button>
              ))}
            </div>
          </div>
        </div>

        {parsed.error ? (
          <p role="alert" className="text-sm font-semibold text-destructive">
            {parsed.error}
          </p>
        ) : null}

        <div className="rounded-2xl bg-surface2 px-4 py-3" data-testid="plate-calculator-result">
          <p className="text-xs font-semibold uppercase tracking-wide text-text3">Par côté</p>
          {solution == null ? (
            <p className="mt-1 text-sm text-text2">Saisissez une charge pour voir les disques.</p>
          ) : solution.status === 'bar_only' ? (
            <p className="mt-1 font-display text-xl font-black">Barre seule</p>
          ) : (
            <p className="mt-1 font-display text-xl font-black" data-testid="plate-calculator-plates">
              {formatPlatesPerSideLabel(solution.platesPerSide)}
            </p>
          )}
          {solution?.status === 'approx' ? (
            <p className="mt-1 text-sm text-text2" role="status">
              Charge exacte impossible avec les disques standards : {formatPlateKg(solution.totalKg)} kg au
              plus près (il manque {formatPlateKg(solution.remainderKg)} kg).
            </p>
          ) : null}
          {solution?.status === 'bar_only' && targetKg != null && targetKg < barKg ? (
            <p className="mt-1 text-sm text-text2">La barre pèse déjà {barKg} kg.</p>
          ) : null}
        </div>

        <div className="rounded-2xl bg-surface2 px-4 py-3" data-testid="plate-calculator-1rm">
          <p className="text-xs font-semibold uppercase tracking-wide text-text3">1RM estimé</p>
          {oneRepMax != null ? (
            <p className="mt-1 text-sm text-text2">
              <span className="font-display text-xl font-black text-foreground">
                {formatPlateKg(oneRepMax)} kg
              </span>{' '}
              pour {reps} rép. (formule d&apos;Epley)
            </p>
          ) : (
            <p className="mt-1 text-sm text-text2">
              Saisissez les répétitions de la série pour estimer le 1RM.
            </p>
          )}
        </div>
      </div>

      <div className="flex gap-2 border-t border-border px-4 py-3">
        <Button type="button" variant="soft" className="flex-1 rounded-full" onClick={onClose}>
          Fermer
        </Button>
        <Button
          type="button"
          className="flex-1 rounded-full"
          disabled={targetKg == null}
          onClick={handleApply}
        >
          Appliquer
        </Button>
      </div>
    </>
  )
}
