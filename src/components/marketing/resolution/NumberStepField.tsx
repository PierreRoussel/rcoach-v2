import { Minus, Plus } from 'lucide-react'
import { useEffect, useRef } from 'react'

import { Button } from '@/components/ui/button'
import { ChoiceChip } from '@/design-system'
import { clampStepValue, type FunnelNumberStep } from '@/lib/marketing/resolution-campaigns'
import { tapFeedback } from '@/lib/marketing/tap-feedback'

type NumberStepFieldProps = {
  step: FunnelNumberStep
  value: number
  onChange: (value: number) => void
}

function formatValue(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace('.', ',')
}

/**
 * Sélecteur de valeur plein écran : gros chiffre, boutons −/+ (maintien = défilement rapide),
 * curseur et valeurs en un tap. Le chiffre « rebondit » à chaque changement.
 */
export function NumberStepField({ step, value, onChange }: NumberStepFieldProps) {
  const bumpRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const node = bumpRef.current
    if (!node) return
    node.classList.remove('ob-pop')
    void node.offsetWidth
    node.classList.add('ob-pop')
  }, [value])

  function nudge(direction: 1 | -1) {
    const next = clampStepValue(step, value + direction * step.step)
    if (next !== value) {
      tapFeedback()
      onChange(next)
    }
  }

  return (
    <div className="flex flex-col items-center gap-6">
      <div className="flex w-full items-center justify-between gap-3">
        <HoldRepeatButton
          label={`Moins ${formatValue(step.step)} ${step.unit}`}
          disabled={value <= step.min}
          onStep={() => nudge(-1)}
        >
          <Minus className="size-6" />
        </HoldRepeatButton>
        <p
          className="flex min-w-0 items-baseline justify-center gap-1.5 tabular-nums"
          aria-live="polite"
          data-testid={`funnel-value-${step.key}`}
        >
          <span ref={bumpRef} className="inline-block text-[64px] leading-none font-bold tracking-tight">
            {step.prefix ?? ''}
            {formatValue(value)}
          </span>
          <span className="text-xl font-semibold text-text2">{step.unit}</span>
        </p>
        <HoldRepeatButton
          label={`Plus ${formatValue(step.step)} ${step.unit}`}
          disabled={value >= step.max}
          onStep={() => nudge(1)}
        >
          <Plus className="size-6" />
        </HoldRepeatButton>
      </div>

      <input
        type="range"
        min={step.min}
        max={step.max}
        step={step.step}
        value={value}
        onChange={(event) => onChange(clampStepValue(step, Number(event.target.value)))}
        aria-label={step.title}
        className="h-11 w-full cursor-pointer accent-[var(--brand-accent)]"
      />

      {step.quick ? (
        <div className="flex flex-wrap justify-center gap-2" role="radiogroup" aria-label="Valeurs rapides">
          {step.quick.map((quick) => (
            <ChoiceChip
              key={quick}
              role="radio"
              label={`${step.prefix ?? ''}${quick} ${step.unit}`}
              selected={value === quick}
              onToggle={() => {
                tapFeedback()
                onChange(quick)
              }}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}

type HoldRepeatButtonProps = {
  label: string
  disabled: boolean
  onStep: () => void
  children: React.ReactNode
}

/** Bouton rond −/+ : un tap = un pas ; maintenu, il accélère (380 ms → 50 ms). */
function HoldRepeatButton({ label, disabled, onStep, children }: HoldRepeatButtonProps) {
  const onStepRef = useRef(onStep)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    onStepRef.current = onStep
  })

  useEffect(() => {
    if (disabled) stop()
  }, [disabled])

  useEffect(() => stop, [])

  function stop() {
    if (timerRef.current != null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }

  function start() {
    stop()
    onStepRef.current()
    let delay = 380
    const tick = () => {
      onStepRef.current()
      delay = Math.max(50, delay * 0.8)
      timerRef.current = window.setTimeout(tick, delay)
    }
    timerRef.current = window.setTimeout(tick, delay)
  }

  return (
    <Button
      type="button"
      size="icon"
      className="size-14 touch-none select-none"
      aria-label={label}
      disabled={disabled}
      onPointerDown={(event) => {
        event.preventDefault()
        start()
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onStep()
        }
      }}
    >
      {children}
    </Button>
  )
}
