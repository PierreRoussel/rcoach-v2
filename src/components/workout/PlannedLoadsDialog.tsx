import { Plus, X } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { FullPageDialog } from '@/components/ui/full-page-dialog'
import { Input } from '@/components/ui/input'
import { DisplayExerciseName } from '@/components/workout/DisplayExerciseName'
import {
  fillWorkingSets,
  PLANNED_MAX_SETS,
  toPlannedSet,
  type PlannedLine,
  type PlannedSet,
} from '@/lib/schedule/planned-loads'
import { describeActionError } from '@/lib/ui/query-error'
import { parseRepsInput, parseWeightInput } from '@/lib/workout/set-input-bounds'

type PlannedLoadsDialogProps = {
  title: string
  description: string
  /** Séries affichées à l'ouverture (déjà adaptées le cas échéant). */
  lines: PlannedLine[]
  onSave: (lines: PlannedLine[]) => Promise<unknown>
  onClose: () => void
  /** Revenir aux charges du modèle (proposé seulement si la date est déjà adaptée). */
  onReset?: () => Promise<unknown>
}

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
}: {
  value: number | null
  parse: typeof parseWeightInput
  label: string
  unit: string
  onChange: (value: number | null) => void
}) {
  const [raw, setRaw] = useState<string | null>(null)
  const text = raw ?? (value == null ? '' : String(value).replace('.', ','))
  const invalid = parseField(text, parse) === undefined
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1.5">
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

function ExerciseLoads({
  line,
  position,
  onChange,
}: {
  line: PlannedLine
  position: number
  onChange: (sets: PlannedSet[]) => void
}) {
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
    <section className="space-y-3 rounded-[20px] bg-surface p-4" data-testid="planned-loads-exercise">
      <h3 className="text-base font-bold">
        <DisplayExerciseName name={line.exerciseName ?? 'Exercice'} exerciseId={line.exerciseId} />
      </h3>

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
            <li key={index} className="flex items-center gap-2" data-testid="planned-loads-set">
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
    </section>
  )
}

/** Séries, répétitions et charges d'une seule date ; le modèle n'est jamais modifié. */
export function PlannedLoadsDialog({
  title,
  description,
  lines: initialLines,
  onSave,
  onClose,
  onReset,
}: PlannedLoadsDialogProps) {
  const [lines, setLines] = useState(initialLines)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(action: () => Promise<unknown>) {
    setPending(true)
    setError(null)
    try {
      await action()
      onClose()
    } catch (actionError) {
      setError(describeActionError(actionError, 'Enregistrement impossible.'))
      setPending(false)
    }
  }

  return (
    <FullPageDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={title}
      description={description}
      footer={
        <div className="space-y-2">
          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
          <Button type="button" variant="pill" disabled={pending} onClick={() => void run(() => onSave(lines))}>
            {pending ? 'Enregistrement…' : 'Enregistrer pour cette date'}
          </Button>
          {onReset ? (
            <Button type="button" variant="ghost" className="w-full" disabled={pending} onClick={() => void run(onReset)}>
              Revenir aux charges du modèle
            </Button>
          ) : null}
        </div>
      }
    >
      <div className="space-y-4">
        {lines.map((line, index) =>
          line.sets.length > 0 ? (
            <ExerciseLoads
              key={index}
              line={line}
              position={index}
              onChange={(sets) =>
                setLines((current) => current.map((item, i) => (i === index ? { ...item, sets } : item)))
              }
            />
          ) : null,
        )}
        {lines.every((line) => line.sets.length === 0) ? (
          <p className="text-sm text-text2">Cette séance n’a pas de séries à adapter.</p>
        ) : null}
      </div>
    </FullPageDialog>
  )
}
