import {
  formatMacroBalanceSentence,
  formatMacroBalanceShort,
  resolveMacroBalance,
} from '@/lib/nutrition/macro-balance'
import {
  MACRO_NUTRIENT_LABELS,
  macroIndicatorStyle,
  macroStatTextStyle,
  macroTrackStyle,
  type MacroNutrient,
} from '@/lib/nutrition/macro-visuals'
import { formatNutrient } from '@/lib/nutrition/nutrient-math'
import { cn } from '@/lib/utils'

type MacroProgressBarsProps = {
  carbs: { current: number; target: number }
  protein: { current: number; target: number }
  fat: { current: number; target: number }
  className?: string
}

function MacroBar({
  macro,
  current,
  target,
}: {
  macro: MacroNutrient
  current: number
  target: number
}) {
  const progress = target > 0 ? Math.min((current / target) * 100, 100) : 0
  const balance = resolveMacroBalance(current, target)
  const balanceLabel = formatMacroBalanceShort(balance)
  const amountLabel = `${formatNutrient(current)} / ${formatNutrient(target)} g`
  const balanceSentence = formatMacroBalanceSentence(macro, balance)

  return (
    <div className="macro-bar flex min-w-0 flex-col gap-1.5" data-macro={macro}>
      <span className="text-[13px] font-semibold" style={macroStatTextStyle(macro)}>
        {MACRO_NUTRIENT_LABELS[macro]}
      </span>
      <div
        className="macro-bar__progress h-2 w-full overflow-hidden rounded"
        style={macroTrackStyle()}
        role="progressbar"
        aria-label={MACRO_NUTRIENT_LABELS[macro]}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress)}
        aria-valuetext={
          balanceSentence
            ? `${formatNutrient(current)} g sur ${formatNutrient(target)} g. ${balanceSentence}`
            : undefined
        }
      >
        {progress > 0 ? (
          <div
            className="h-full rounded transition-[width] duration-500"
            style={{ ...macroIndicatorStyle(macro), width: `${progress}%` }}
          />
        ) : null}
      </div>
      <span className="text-xs text-text2 tabular-nums">{amountLabel}</span>
      {balanceLabel ? (
        <span
          className="text-xs font-semibold text-foreground tabular-nums"
          data-testid={`macro-balance-${macro}`}
        >
          {balanceLabel}
        </span>
      ) : null}
    </div>
  )
}

export function MacroProgressBars({
  carbs,
  protein,
  fat,
  className,
}: MacroProgressBarsProps) {
  return (
    <div className={cn('macro-progress-grid grid grid-cols-3 gap-3', className)}>
      <MacroBar macro="carbs" current={carbs.current} target={carbs.target} />
      <MacroBar macro="protein" current={protein.current} target={protein.target} />
      <MacroBar macro="fat" current={fat.current} target={fat.target} />
    </div>
  )
}
