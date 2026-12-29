import { useId } from 'react'

import type { FieldsProps } from '@/components/activity/formats/contract'
import { intervalsDone, ROUND, stopPoints, wodFieldsError } from '@/components/activity/formats/wod/logic'
import { NumberRow } from '@/components/activity/formats/wod/NumberRow'
import { isStepped, MAX_NAME, readPlan, roundReps, targetMarks } from '@/components/activity/formats/wod/plan'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { activityMarks } from '@/lib/activity/session'
import type { ActivityDraft } from '@/lib/activity/types'
import { cn } from '@/lib/utils'

const text = (value: unknown) => (typeof value === 'string' ? value : '')

function Scaled({ fields, onChange }: Pick<FieldsProps, 'fields' | 'onChange'>) {
  const id = useId()
  return (
    <div className="flex min-h-11 items-center justify-between gap-4">
      <div>
        <label htmlFor={id} className="text-base font-bold">
          J’ai adapté
        </label>
        <p id={`${id}-help`} className="text-sm text-text2">
          Charge ou mouvement plus facile que prévu
        </p>
      </div>
      <Switch
        id={id}
        aria-describedby={`${id}-help`}
        checked={fields.scaled === true}
        onCheckedChange={(scaled) => onChange({ scaled })}
      />
    </div>
  )
}

/** AMRAP, limite atteinte ou chrono libre : jusqu'où est allé le tour inachevé. */
function UnfinishedRound({ draft, fields, onChange }: { draft: ActivityDraft } & Pick<FieldsProps, 'fields' | 'onChange'>) {
  const plan = readPlan(draft.setup)
  const round = activityMarks(draft.events, ROUND).length
  const target = targetMarks(plan)
  if (target !== null && round >= target) return null
  const stepped = isStepped(plan)
  const points = stepped ? [] : stopPoints(plan, round)
  const full = stepped ? 0 : roundReps(plan, round)
  const extra = typeof fields.extra === 'number' ? fields.extra : 0
  const set = (value: number) => onChange({ extra: value })
  return (
    <div className="space-y-2">
      <p className="text-base font-bold">{stepped ? 'Et dans l’étape en cours\u00a0?' : 'Où t’es-tu arrêté dans le dernier tour\u00a0?'}</p>
      {points.length > 1 ? (
        <div className="grid grid-cols-3 gap-2">
          {points.map(({ reps, after }) => (
            <button
              key={reps}
              type="button"
              aria-pressed={extra === reps}
              onClick={() => set(reps)}
              className={cn(
                'min-h-[52px] min-w-0 rounded-[14px] px-1.5 py-2 text-sm leading-tight outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus',
                extra === reps ? 'bg-(--sport) font-bold text-bg' : 'bg-surface2 font-semibold',
              )}
            >
              <span className="[overflow-wrap:anywhere]">{after ? `Après ${after}` : 'Au début'}</span>
            </button>
          ))}
        </div>
      ) : null}
      <NumberRow label="Reps en plus" value={extra} min={0} max={full > 0 ? full - 1 : 9_999} onChange={set} />
    </div>
  )
}

function IntervalReps({ draft, seconds, fields, onChange }: { draft: ActivityDraft } & Pick<FieldsProps, 'seconds' | 'fields' | 'onChange'>) {
  const plan = readPlan(draft.setup)
  const reps = Array.isArray(fields.reps) ? fields.reps : []
  const done = Math.max(1, intervalsDone(plan, seconds))
  return (
    <fieldset className="space-y-3">
      <legend className="text-base font-bold">
        Reps par intervalle <span className="font-normal text-text2">(facultatif)</span>
      </legend>
      <div className="grid grid-cols-4 gap-2">
        {Array.from({ length: done }, (_, index) => (
          <Input
            key={index}
            aria-label={`Intervalle ${index + 1}`}
            inputMode="numeric"
            maxLength={3}
            className="px-1 text-center"
            placeholder={String(index + 1)}
            value={text(reps[index])}
            onChange={(event) =>
              onChange({
                reps: Array.from({ length: done }, (_item, at) =>
                  at === index ? event.target.value.replace(/\D/g, '') : text(reps[at]),
                ),
              })
            }
          />
        ))}
      </div>
    </fieldset>
  )
}

function PastFields({ fields, onChange }: Pick<FieldsProps, 'fields' | 'onChange'>) {
  const id = useId()
  const error = wodFieldsError(fields)
  return (
    <>
      <div className="space-y-2">
        <label htmlFor={`${id}-name`} className="block text-base font-bold">
          Nom du WOD <span className="font-normal text-text2">(facultatif)</span>
        </label>
        <Input
          id={`${id}-name`}
          autoComplete="off"
          maxLength={MAX_NAME}
          value={text(fields.name)}
          onChange={(event) => onChange({ name: event.target.value })}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        {([['rounds', 'Tours'], ['extra', 'Reps en plus']] as const).map(([key, label]) => (
          <div key={key} className="space-y-2">
            <label htmlFor={`${id}-${key}`} className="block text-base font-bold">
              {label}
            </label>
            <Input
              id={`${id}-${key}`}
              inputMode="numeric"
              autoComplete="off"
              maxLength={5}
              aria-invalid={error !== null}
              value={text(fields[key])}
              onChange={(event) => onChange({ [key]: event.target.value })}
            />
          </div>
        ))}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </>
  )
}

export default function Fields({ draft, fields, onChange, seconds }: FieldsProps) {
  const props = { fields, onChange }
  return (
    <div className="space-y-5">
      {!draft ? (
        <PastFields {...props} />
      ) : readPlan(draft.setup).type === 'tabata' ? (
        <IntervalReps draft={draft} seconds={seconds} {...props} />
      ) : (
        <UnfinishedRound draft={draft} {...props} />
      )}
      <Scaled {...props} />
    </div>
  )
}
