import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { Plus, X } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  fillWorkingSets,
  PLANNED_MAX_SETS,
  reuseLastLoads,
  toPlannedSet,
  type PlannedLine,
  type PlannedSet,
} from '@/lib/schedule/planned-loads'
import type { LastLoads } from '@/lib/workout/last-loads'
import { summarizePrescribedSets } from '@/lib/workout/prescription-deviation'
import { isRpeValue } from '@/lib/workout/rpe-values'
import { parseRepsInput, parseRpeInput, parseWeightInput } from '@/lib/workout/set-input-bounds'
import { cn } from '@/lib/utils'

function parseField(raw: string, parse: typeof parseWeightInput): number | null | undefined {
  const parsed = parse(raw)
  return parsed.error ? undefined : parsed.value
}

/** Champ texte tolérant (« 62,5 ») : la valeur invalide est signalée et n'est pas transmise. */
function NumberField({
  value,
  parse,
  label,
  unit,
  onChange,
  className,
}: {
  value: number | null
  parse: typeof parseWeightInput
  label: string
  unit: string
  onChange: (value: number | null) => void
  className?: string
}) {
  const [raw, setRaw] = useState<string | null>(null)
  const text = raw ?? (value == null ? '' : String(value).replace('.', ','))
  const invalid = parseField(text, parse) === undefined
  return (
    <div className={cn('flex min-w-0 flex-1 items-center gap-1.5', className)}>
      <Input
        inputMode="decimal"
        aria-label={label}
        aria-invalid={invalid || undefined}
        placeholder="—"
        className="h-11 rounded-[12px] px-2 text-center"
        value={text}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => {
          setRaw(event.target.value)
          const next = parseField(event.target.value, parse)
          if (next !== undefined) onChange(next)
        }}
        onBlur={() => setRaw(null)}
      />
      <span className="shrink-0 text-[13px] text-text2">{unit}</span>
    </div>
  )
}

/** RPE cible : même échelle que le choix proposé à l'athlète (6 à 10, par demi-point). */
function parseTargetRpe(raw: string): ReturnType<typeof parseRpeInput> {
  const parsed = parseRpeInput(raw)
  return parsed.value == null || isRpeValue(parsed.value) ? parsed : { value: null, error: 'RPE entre 6 et 10.' }
}

type ExerciseSetsEditorProps = {
  line: PlannedLine
  position: number
  onChange: (sets: PlannedSet[]) => void
  /** Dernières séries réalisées sur cet exercice, pour choisir la charge. */
  lastLoads?: LastLoads | null
  /** Ajoute un RPE cible par série. */
  withTargetRpe?: boolean
}

/** Séries d'un exercice : répétitions, charge et, au choix, RPE cible. */
export function ExerciseSetsEditor({
  line,
  position,
  onChange,
  lastLoads = null,
  withTargetRpe = false,
}: ExerciseSetsEditorProps) {
  const working = line.sets.filter((set) => set.setType !== 'warmup')
  const timed = working.length > 0 && working.every((set) => set.reps == null && set.durationSeconds != null)
  const [count, setCount] = useState<number | null>(working.length || null)
  const [reps, setReps] = useState<number | null>(working[0]?.reps ?? null)
  const [weight, setWeight] = useState<number | null>(working[0]?.weightKg ?? null)
  const prefix = `Exercice ${position + 1}`

  function updateSet(index: number, changes: Partial<PlannedSet>) {
    onChange(line.sets.map((set, i) => (i === index ? { ...set, ...changes } : set)))
  }

  return (
    <div className="space-y-3">
      {lastLoads ? (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1" data-testid="last-loads">
          <p className="min-w-0 text-[13px] text-text2">
            Dernière fois, le {format(new Date(lastLoads.startedAt), 'd MMM', { locale: fr })} :{' '}
            <span className="font-semibold tabular-nums text-text">{summarizePrescribedSets(lastLoads.sets)}</span>
          </p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`${prefix} : reprendre ces charges`}
            onClick={() => onChange(reuseLastLoads(line.sets, lastLoads.sets))}
          >
            Reprendre
          </Button>
        </div>
      ) : null}

      {timed ? null : (
        <div className="space-y-2 rounded-[14px] bg-surface2 p-3">
          <p className="text-[13px] font-semibold text-text2">Toutes les séries d’un coup</p>
          <div className="flex items-center gap-2">
            <NumberField value={count} parse={parseRepsInput} label={`${prefix} : nombre de séries`} unit="×" onChange={setCount} />
            <NumberField value={reps} parse={parseRepsInput} label={`${prefix} : répétitions pour toutes les séries`} unit="reps" onChange={setReps} />
            <NumberField value={weight} parse={parseWeightInput} label={`${prefix} : charge pour toutes les séries`} unit="kg" onChange={setWeight} />
          </div>
          <Button
            type="button"
            variant="soft"
            size="sm"
            className="min-h-11 w-full bg-surface"
            disabled={!count}
            onClick={() => onChange(fillWorkingSets(line.sets, { count: count ?? 1, reps, weightKg: weight }))}
          >
            Appliquer
          </Button>
        </div>
      )}

      <ol className="space-y-2">
        {line.sets.map((set, index) => {
          const isWarmup = set.setType === 'warmup'
          const rank = line.sets.slice(0, index + 1).filter((item) => item.setType !== 'warmup').length
          const label = isWarmup ? 'Échauf.' : `Série ${rank}`
          const isTimedSet = set.reps == null && set.durationSeconds != null
          return (
            <li
              key={index}
              className={cn('flex items-center gap-2', withTargetRpe && 'flex-wrap sm:flex-nowrap')}
              data-testid="planned-loads-set"
            >
              <span className="w-14 shrink-0 text-[13px] text-text2">{label}</span>
              {isTimedSet ? (
                <NumberField
                  value={set.durationSeconds}
                  parse={parseRepsInput}
                  label={`${prefix}, ${label} : durée`}
                  unit="s"
                  onChange={(durationSeconds) => durationSeconds && updateSet(index, { durationSeconds })}
                />
              ) : (
                <NumberField
                  value={set.reps}
                  parse={parseRepsInput}
                  label={`${prefix}, ${label} : répétitions`}
                  unit="reps"
                  onChange={(next) => updateSet(index, { reps: next })}
                />
              )}
              <NumberField
                value={set.weightKg}
                parse={parseWeightInput}
                label={`${prefix}, ${label} : charge`}
                unit="kg"
                onChange={(weightKg) => updateSet(index, { weightKg })}
              />
              {withTargetRpe ? (
                <NumberField
                  value={set.targetRpe}
                  parse={parseTargetRpe}
                  label={`${prefix}, ${label} : RPE cible`}
                  unit="RPE"
                  className="order-last basis-full pr-13 pl-16 sm:order-none sm:basis-0 sm:p-0"
                  onChange={(targetRpe) => updateSet(index, { targetRpe })}
                />
              ) : null}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0"
                aria-label={`${prefix} : retirer ${label}`}
                disabled={line.sets.length <= 1}
                onClick={() => onChange(line.sets.filter((_, i) => i !== index))}
              >
                <X className="size-4" />
              </Button>
            </li>
          )
        })}
      </ol>
      <Button
        type="button"
        variant="soft"
        size="sm"
        className="min-h-11"
        disabled={line.sets.length >= PLANNED_MAX_SETS}
        onClick={() => onChange([...line.sets, { ...(line.sets.at(-1) ?? toPlannedSet({})), setType: 'normal' }])}
      >
        <Plus className="size-4" />
        Ajouter une série
      </Button>
    </div>
  )
}
