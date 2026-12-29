import { Pencil, Plus } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'

import type { SetupProps } from '@/components/activity/formats/contract'
import { NumberRow } from '@/components/activity/formats/wod/NumberRow'
import {
  isStepped,
  LIMITS,
  MAX_MOVES,
  MAX_NAME,
  MOVE_UNITS,
  type MoveUnit,
  parseReps,
  plannedRounds,
  readPlan,
  type WodMove,
  type WodPlan,
  type WodType,
} from '@/components/activity/formats/wod/plan'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { cn } from '@/lib/utils'

const TYPES: Array<{ type: WodType; label: string; help: string }> = [
  { type: 'amrap', label: 'AMRAP', help: 'Le plus de tours possible dans le temps.' },
  { type: 'fortime', label: 'For time', help: 'Tout finir, le plus vite possible.' },
  { type: 'emom', label: 'EMOM', help: 'Un exercice au début de chaque intervalle.' },
  { type: 'tabata', label: 'Tabata', help: 'Effort, repos, et on recommence.' },
  { type: 'free', label: 'Libre', help: 'Un chrono qui monte et des tours à marquer.' },
]

const SUGGESTIONS = [
  'Tractions', 'Pompes', 'Squats', 'Burpees', 'Thrusters', 'Wall balls', 'Kettlebell swings', 'Box jumps',
  'Double unders', 'Soulevés de terre', 'Épaulés', 'Épaulés-jetés', 'Arrachés', 'Fentes', 'Sit-ups', 'Toes to bar',
  'Muscle-ups', 'Pompes en équilibre', 'Dips', 'Mountain climbers', 'Jumping jacks', 'Course', 'Rameur', 'SkiErg',
  'Assault bike', 'Corde à sauter', 'Gainage', 'Montées de corde',
]
const UNIT_LABELS: Record<MoveUnit, string> = { reps: 'reps', m: 'mètres', cal: 'calories', s: 'secondes' }

const plain = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()

function MoveEditor({
  move,
  onChange,
  onRemove,
  onDone,
}: {
  move: WodMove
  onChange: (move: WodMove) => void
  onRemove: () => void
  onDone: () => void
}) {
  const id = useId()
  const nameRef = useRef<HTMLInputElement>(null)
  // Le bouton touché vient de disparaître : le champ prend sa place.
  useEffect(() => nameRef.current?.focus(), [])
  const [reps, setReps] = useState(move.reps.join('-'))
  const [kg, setKg] = useState(move.kg === null ? '' : String(move.kg).replace('.', ','))
  const typed = plain(move.name)
  const matches = SUGGESTIONS.filter((name) => plain(name) !== typed && plain(name).includes(typed)).slice(0, 6)
  const badReps = parseReps(reps) === null
  const weight = kg.trim() === '' ? null : Number(kg.replace(',', '.'))
  const badKg = weight !== null && !(weight > 0 && weight <= 500)

  return (
    <div className="space-y-3 rounded-2xl bg-surface2 p-4" data-testid="wod-move-editor">
      <div className="space-y-1.5">
        <label htmlFor={`${id}-name`} className="text-sm font-semibold">
          Mouvement
        </label>
        <Input
          id={`${id}-name`}
          ref={nameRef}
          autoComplete="off"
          maxLength={MAX_NAME}
          value={move.name}
          onChange={(event) => onChange({ ...move, name: event.target.value })}
        />
      </div>
      {matches.length > 0 ? (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Suggestions">
          {matches.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => onChange({ ...move, name })}
              className="min-h-11 rounded-[22px] bg-surface px-3.5 text-sm font-semibold outline-none focus-visible:outline-3 focus-visible:outline-focus"
            >
              {name}
            </button>
          ))}
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label htmlFor={`${id}-reps`} className="text-sm font-semibold">
            Quantité
          </label>
          <Input
            id={`${id}-reps`}
            inputMode="text"
            autoComplete="off"
            placeholder="10 ou 21-15-9"
            aria-invalid={badReps}
            aria-describedby={badReps ? `${id}-error` : undefined}
            value={reps}
            onChange={(event) => {
              setReps(event.target.value)
              const parsed = parseReps(event.target.value)
              if (parsed) onChange({ ...move, reps: parsed })
            }}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`${id}-unit`} className="text-sm font-semibold">
            Unité
          </label>
          <NativeSelect
            id={`${id}-unit`}
            className="h-[52px] text-base"
            value={move.unit}
            onChange={(event) => onChange({ ...move, unit: event.target.value as MoveUnit })}
          >
            {MOVE_UNITS.map((unit) => (
              <option key={unit} value={unit}>
                {UNIT_LABELS[unit]}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>
      <div className="space-y-1.5">
        <label htmlFor={`${id}-kg`} className="text-sm font-semibold">
          Charge en kg <span className="font-normal text-text2">(facultatif)</span>
        </label>
        <Input
          id={`${id}-kg`}
          inputMode="decimal"
          autoComplete="off"
          aria-invalid={badKg}
          aria-describedby={badKg ? `${id}-error` : undefined}
          value={kg}
          onChange={(event) => {
            setKg(event.target.value)
            const value = event.target.value.trim() === '' ? null : Number(event.target.value.replace(',', '.'))
            if (value === null || (value > 0 && value <= 500)) onChange({ ...move, kg: value })
          }}
        />
      </div>
      {badReps || badKg ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {badReps ? 'Écris un nombre, ou un nombre par tour : 21-15-9.' : 'Indique une charge entre 0 et 500 kg.'}
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        <Button type="button" variant="ghost" className="text-destructive" onClick={onRemove}>
          Retirer
        </Button>
        <Button type="button" variant="soft" className="bg-surface" disabled={badReps || badKg || !move.name.trim()} onClick={onDone}>
          OK
        </Button>
      </div>
    </div>
  )
}

function MoveList({ plan, onChange }: { plan: WodPlan; onChange: (moves: WodMove[]) => void }) {
  const [editing, setEditing] = useState<number | null>(null)
  const replace = (index: number, move: WodMove) => onChange(plan.moves.map((item, at) => (at === index ? move : item)))
  return (
    <>
      {plan.moves.length > 0 ? (
        <ol className="space-y-1">
          {plan.moves.map((move, index) => (
            <li key={index}>
              {editing === index ? (
                <MoveEditor
                  move={move}
                  onChange={(next) => replace(index, next)}
                  onRemove={() => {
                    onChange(plan.moves.filter((_, at) => at !== index))
                    setEditing(null)
                  }}
                  onDone={() => setEditing(null)}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setEditing(index)}
                  className="flex min-h-11 w-full items-center gap-3 rounded-xl text-left text-lg font-bold outline-none focus-visible:outline-3 focus-visible:outline-focus"
                >
                  <span className="min-w-12 shrink-0 text-right text-(--sport)">
                    {move.reps.join('-')}
                    {move.reps.length > 0 && move.unit !== 'reps' ? ` ${move.unit}` : ''}
                  </span>
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    {move.name || 'Sans nom'}
                    {move.kg ? <span className="ml-2 text-sm font-normal text-text2">{move.kg.toLocaleString('fr-FR')} kg</span> : null}
                  </span>
                  <Pencil className="size-4 shrink-0 text-text2" aria-hidden />
                  <span className="sr-only">Modifier</span>
                </button>
              )}
            </li>
          ))}
        </ol>
      ) : null}
      {editing === null && plan.moves.length < MAX_MOVES ? (
        <Button
          type="button"
          variant="soft"
          className="w-full bg-surface2"
          onClick={() => {
            onChange([...plan.moves, { name: '', reps: [], unit: 'reps', kg: null }])
            setEditing(plan.moves.length)
          }}
        >
          <Plus className="size-5" aria-hidden />
          Ajouter un mouvement
        </Button>
      ) : null}
    </>
  )
}

export default function Setup({ setup, onChange }: SetupProps) {
  const id = useId()
  const plan = readPlan(setup)
  const rounds = plannedRounds(plan)
  const imposed = plan.moves.some((move) => move.reps.length > 1)
  const update = (change: Partial<WodPlan>) => onChange({ ...plan, ...change })
  const row = (key: keyof typeof LIMITS) => ({
    min: LIMITS[key][0],
    max: LIMITS[key][1],
    onChange: (value: number) => update({ [key]: value }),
  })

  return (
    <>
      <div role="group" aria-label="Chrono" className="grid grid-cols-5 rounded-2xl bg-surface p-1">
        {TYPES.map(({ type, label }) => (
          <button
            key={type}
            type="button"
            aria-pressed={plan.type === type}
            onClick={() => update({ type })}
            className={cn(
              'min-h-11 min-w-0 rounded-xl text-[13px] outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus',
              plan.type === type ? 'bg-surface2 font-bold' : 'font-semibold text-text2',
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="text-sm text-text2">{TYPES.find(({ type }) => type === plan.type)?.help}</p>

      {plan.type === 'free' ? null : (
        <section className="rounded-[20px] bg-surface px-5 py-3">
          {plan.type === 'amrap' || plan.type === 'emom' ? (
            <NumberRow label="Durée" value={plan.minutes} display={`${plan.minutes} min`} {...row('minutes')} />
          ) : null}
          {plan.type === 'emom' ? (
            <NumberRow label="Intervalle" value={plan.interval} display={`${plan.interval} s`} step={10} {...row('interval')} />
          ) : null}
          {plan.type === 'fortime' ? (
            <>
              {imposed ? (
                <p className="flex min-h-[52px] items-center justify-between text-base">
                  Tours <span className="text-xl font-bold">{rounds}</span>
                </p>
              ) : (
                <NumberRow label="Tours" value={plan.rounds} {...row('rounds')} />
              )}
              <NumberRow
                label="Limite"
                value={plan.cap ?? 0}
                display={plan.cap === null ? 'aucune' : `${plan.cap} min`}
                min={0}
                max={LIMITS.cap[1]}
                onChange={(cap) => update({ cap: cap || null })}
              />
            </>
          ) : null}
          {plan.type === 'tabata' ? (
            <>
              <NumberRow label="Effort" value={plan.work} display={`${plan.work} s`} step={5} {...row('work')} />
              <NumberRow label="Repos" value={plan.rest} display={`${plan.rest} s`} step={5} {...row('rest')} />
              <NumberRow label="Répétitions" value={plan.sets} {...row('sets')} />
            </>
          ) : null}
        </section>
      )}

      {plan.type === 'emom' ? (
        <p className="text-sm text-text2">
          Tu passes dans la séance EMOM : ajoutes-y tes exercices, ils comptent dans ton volume.
        </p>
      ) : (
        <section className="space-y-3 rounded-[20px] bg-surface p-5">
          <h2 className="text-base font-bold">
            {plan.type === 'tabata' ? 'Exercices, à tour de rôle' : isStepped(plan) ? 'Les étapes, dans l’ordre' : 'Un tour'}{' '}
            <span className="font-normal text-text2">(facultatif)</span>
          </h2>
          <MoveList plan={plan} onChange={(moves) => update({ moves })} />
          <div className="space-y-1.5">
            <label htmlFor={`${id}-name`} className="text-sm font-semibold">
              Nom du WOD <span className="font-normal text-text2">(facultatif)</span>
            </label>
            <Input
              id={`${id}-name`}
              autoComplete="off"
              maxLength={MAX_NAME}
              value={typeof setup.name === 'string' ? setup.name : ''}
              onChange={(event) => onChange({ ...plan, name: event.target.value })}
            />
          </div>
        </section>
      )}
    </>
  )
}
