import { Minus, Plus, Undo2 } from 'lucide-react'
import type { ReactNode } from 'react'

import type { ActivityFormatDefinition, FieldsProps, LiveProps, RecapProps } from '@/components/activity/formats/contract'
import {
  activityDots,
  buildFreeResult,
  CLIMB,
  CLIMB_MODES,
  climbChoice,
  climbDots,
  COUNT,
  countDots,
  countWords,
  type DotSpec,
  draftClimbs,
  draftCount,
  draftHoles,
  freeData,
  freeFieldsError,
  freeProgress,
  freeStats,
  freeSummary,
  gestureOf,
  HOLE,
  holeDots,
  isSent,
  lastGesture,
  MAX_CLIMBS,
  MAX_COUNT,
  MAX_HOLES,
  MAX_NOTE,
  orbit,
  pyramid,
  stepGrade,
  STROKE,
} from '@/components/activity/formats/free/logic'
import { LiveActionButton, RecapCard } from '@/components/activity/parts'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useActivityStore } from '@/lib/activity/activity-store'
import { formatClock } from '@/lib/activity/format'
import { pluralWord } from '@/lib/i18n/plural'
import { cn } from '@/lib/utils'

/** L'empreinte : un disque, et un point par geste. */
function Orbit({ dots, core }: { dots: readonly DotSpec[]; core: string }) {
  return (
    <svg viewBox="0 0 200 200" className="size-full" aria-hidden>
      <circle cx="100" cy="100" r={dots.length > 24 ? 66 : 68} fill={core} />
      {orbit(dots).map((dot, index) => (
        <circle
          key={index}
          cx={dot.x}
          cy={dot.y}
          r={dot.r}
          fill={dot.hollow ? 'none' : 'var(--sport)'}
          stroke={dot.hollow ? 'var(--line-strong)' : undefined}
          strokeWidth={dot.hollow ? 1.6 : undefined}
        />
      ))}
    </svg>
  )
}

function LiveOrbit({ dots, value, label, seconds }: { dots: readonly DotSpec[]; value?: number; label?: string; seconds: number }) {
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[min(300px,38dvh)]">
      <Orbit dots={dots} core="var(--surface)" />
      <div className="absolute inset-0 grid place-content-center text-center">
        {value === undefined ? (
          <>
            <p className="text-[44px] font-bold leading-none tracking-[-0.03em]">{formatClock(seconds)}</p>
            <p className="mt-1 text-base font-semibold text-text2">Durée</p>
          </>
        ) : (
          <>
            <p className="text-[64px] font-bold leading-none tracking-[-0.04em]">{value}</p>
            <p className="text-base font-semibold">{label}</p>
            <p className="text-base text-text2">{formatClock(seconds)}</p>
          </>
        )}
      </div>
    </div>
  )
}

function RoundButton({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <Button type="button" variant="soft" size="icon" className="size-12 shrink-0 bg-surface2" aria-label={label} disabled={disabled} onClick={onClick}>
      {children}
    </Button>
  )
}

function UndoButton({ draft, undoMark }: Pick<LiveProps, 'draft' | 'undoMark'>) {
  const last = lastGesture(draft)
  return (
    <RoundButton label="Annuler le dernier" disabled={last === null} onClick={() => last && undoMark(last)}>
      <Undo2 className="size-5" aria-hidden />
    </RoundButton>
  )
}

function ClimbLive({ draft, seconds, paused, mark, undoMark }: LiveProps) {
  const { setFields } = useActivityStore.getState()
  const climbs = draftClimbs(draft)
  const sent = climbs.filter(isSent).length
  const choice = climbChoice(draft.fields)
  const easier = stepGrade(choice, -1)
  const harder = stepGrade(choice, 1)
  const blocked = paused || climbs.length >= MAX_CLIMBS
  const grade = choice.grade || 'Sans cotation'
  return (
    <>
      <LiveOrbit dots={climbDots(climbs)} value={sent} label={pluralWord(sent, 'réussi')} seconds={seconds} />
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <div role="group" aria-label="Type" className="grid flex-1 grid-cols-2 gap-1 rounded-2xl bg-surface p-1">
            {CLIMB_MODES.map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={mode === choice.mode}
                onClick={() => setFields({ climbMode: mode, climbGrade: undefined })}
                className={cn(
                  'min-h-11 rounded-xl text-sm capitalize outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus',
                  mode === choice.mode ? 'bg-surface2 font-bold' : 'font-semibold text-text2',
                )}
              >
                {mode}
              </button>
            ))}
          </div>
          <RoundButton label="Cotation plus facile" disabled={easier === null} onClick={() => setFields({ climbGrade: easier })}>
            <Minus className="size-5" aria-hidden />
          </RoundButton>
          <p
            aria-live="polite"
            className={cn('w-16 shrink-0 text-center font-bold leading-tight', choice.grade ? 'text-2xl' : 'text-sm')}
          >
            {grade}
          </p>
          <RoundButton label="Cotation plus dure" disabled={harder === null} onClick={() => setFields({ climbGrade: harder })}>
            <Plus className="size-5" aria-hidden />
          </RoundButton>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="tonal" className="flex-1" disabled={blocked} onClick={() => mark(CLIMB, { ...choice, outcome: 'flash' })}>
            Flash
          </Button>
          <Button type="button" variant="tonal" className="flex-1" disabled={blocked} onClick={() => mark(CLIMB, { ...choice, outcome: 'fail' })}>
            Raté
          </Button>
          <UndoButton draft={draft} undoMark={undoMark} />
        </div>
      </div>
    </>
  )
}

function GolfLive({ draft, seconds, paused, mark, undoMark }: LiveProps) {
  const holes = draftHoles(draft)
  const strokes = holes.at(-1) ?? 0
  return (
    <>
      <LiveOrbit dots={holeDots(holes.filter(Boolean))} value={strokes} label={`Trou ${holes.length}`} seconds={seconds} />
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="tonal"
          className="flex-1"
          disabled={paused || strokes === 0 || holes.length >= MAX_HOLES}
          onClick={() => mark(HOLE)}
        >
          Trou suivant
        </Button>
        <UndoButton draft={draft} undoMark={undoMark} />
      </div>
    </>
  )
}

function CountLive({ draft, seconds, undoMark }: LiveProps) {
  const count = draftCount(draft)
  const { one, many } = countWords(draft.sportKey)
  return (
    <>
      <LiveOrbit dots={countDots(count)} value={count || undefined} label={pluralWord(count, one, many)} seconds={seconds} />
      <div className="grid min-h-12 place-items-center">
        {count > 0 ? (
          <Button type="button" variant="tonal" onClick={() => undoMark(COUNT)}>
            Annuler le dernier
          </Button>
        ) : null}
      </div>
    </>
  )
}

function Live(props: LiveProps) {
  switch (gestureOf(props.draft.sportKey)) {
    case 'climb':
      return <ClimbLive {...props} />
    case 'golf':
      return <GolfLive {...props} />
    case 'count':
      return <CountLive {...props} />
    default:
      return (
        <>
          <LiveOrbit dots={[]} seconds={props.seconds} />
          <p className="text-center text-sm text-text2">Range ton téléphone, tu écriras ta note à la fin.</p>
        </>
      )
  }
}

function LiveAction({ draft, paused, mark }: LiveProps) {
  switch (gestureOf(draft.sportKey)) {
    case 'climb':
      return (
        <LiveActionButton
          disabled={paused || draftClimbs(draft).length >= MAX_CLIMBS}
          onClick={() => mark(CLIMB, { ...climbChoice(draft.fields), outcome: 'top' })}
        >
          Réussi
        </LiveActionButton>
      )
    case 'golf':
      return (
        <LiveActionButton disabled={paused || (draftHoles(draft).at(-1) ?? 0) >= 99} onClick={() => mark(STROKE)}>
          Coup
        </LiveActionButton>
      )
    case 'count':
      return (
        <LiveActionButton disabled={paused || draftCount(draft) >= MAX_COUNT} onClick={() => mark(COUNT)}>
          {countWords(draft.sportKey).action}
        </LiveActionButton>
      )
    default:
      return null
  }
}

function NumberField({ name, label, fields, onChange }: FieldsBase & { name: string; label: string }) {
  const id = `free-${name}`
  const value = fields[name]
  return (
    <div className="flex-1 space-y-2">
      <label htmlFor={id} className="block text-base font-bold">
        {label} <span className="text-sm font-normal text-text2">(facultatif)</span>
      </label>
      <Input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        maxLength={3}
        value={typeof value === 'string' ? value : ''}
        onChange={(event) => onChange({ [name]: event.target.value.replace(/\D/g, '') })}
      />
    </div>
  )
}

type FieldsBase = Pick<FieldsProps, 'fields' | 'onChange'>

/** Séance déjà faite : le nombre que le direct aurait compté. */
function PastNumbers({ sportKey, ...props }: FieldsBase & { sportKey: string }) {
  switch (gestureOf(sportKey)) {
    case 'climb':
      return <NumberField name="count" label="Blocs ou voies réussis" {...props} />
    case 'golf':
      return (
        <div className="grid grid-cols-2 gap-3">
          <NumberField name="strokes" label="Coups" {...props} />
          <NumberField name="holeCount" label="Trous" {...props} />
        </div>
      )
    case 'count':
      return <NumberField name="count" label={countWords(sportKey).stat} {...props} />
    default:
      return null
  }
}

function Fields({ fields, onChange, sportKey, draft }: FieldsProps) {
  const error = freeFieldsError(fields)
  return (
    <div className="space-y-4">
      {draft ? null : <PastNumbers sportKey={sportKey} fields={fields} onChange={onChange} />}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div className="space-y-2">
        <label htmlFor="free-note" className="block text-base font-bold">
          Une note <span className="text-sm font-normal text-text2">(facultatif)</span>
        </label>
        <Textarea
          id="free-note"
          rows={3}
          maxLength={MAX_NOTE}
          placeholder="Ce que tu veux retenir"
          aria-describedby="free-note-hint"
          className="max-h-60 min-h-24 rounded-2xl border-line-strong bg-surface px-4 py-3 md:text-base dark:bg-surface"
          value={typeof fields.note === 'string' ? fields.note : ''}
          onChange={(event) => onChange({ note: event.target.value })}
        />
        <p id="free-note-hint" className="text-sm text-text2">
          Toi seul peux la lire.
        </p>
      </div>
    </div>
  )
}

const MAX_TRIES_DRAWN = 12

function Recap({ activity, previous }: RecapProps) {
  const { climbs, holes, note } = freeData(activity)
  const progress = freeProgress(activity, previous[0])
  return (
    <>
      {progress ? <p className="text-center font-semibold">{progress}</p> : null}
      {CLIMB_MODES.map((mode) => {
        const rows = pyramid(climbs, mode)
        const flashes = climbs.filter((climb) => climb.mode === mode && climb.outcome === 'flash').length
        if (rows.length === 0) return null
        return (
          <RecapCard key={mode} title={mode === 'bloc' ? 'Tes blocs' : 'Tes voies'}>
            <ul className="space-y-1">
              {rows.map(({ grade, sent, failed }) => (
                <li key={grade} className="grid min-h-8 grid-cols-[52px_minmax(0,1fr)_auto] items-center gap-2.5 text-sm">
                  <span className="text-base font-bold">{grade || 'Libre'}</span>
                  <span className="flex h-3.5 gap-[3px]" aria-hidden>
                    {Array.from({ length: Math.min(sent + failed, MAX_TRIES_DRAWN) }, (_, index) => (
                      <span
                        key={index}
                        className={cn('min-w-0 max-w-[22px] flex-1 rounded-[5px]', index < sent ? 'bg-(--sport)' : 'border-[1.5px] border-line-strong')}
                      />
                    ))}
                  </span>
                  <span className="text-text2">
                    {sent} sur {sent + failed}
                  </span>
                </li>
              ))}
            </ul>
            {flashes > 0 ? <p className="mt-3 text-sm text-text2">Dont {flashes} du premier coup.</p> : null}
          </RecapCard>
        )
      })}
      {holes.length > 0 ? (
        <RecapCard title="Ta carte">
          <ol className="grid grid-cols-6 gap-2 text-center">
            {holes.map((strokes, index) => (
              <li key={index} className="rounded-xl bg-surface2 py-1.5">
                <span className="block text-[13px] text-text2">
                  <span className="sr-only">Trou </span>
                  {index + 1}
                </span>
                <span className="block text-xl font-bold leading-tight">{strokes}</span>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-sm text-text2">Tes coups, trou par trou.</p>
        </RecapCard>
      ) : null}
      {note ? (
        <RecapCard title="Ta note">
          <p className="whitespace-pre-wrap text-base [overflow-wrap:anywhere]">{note}</p>
        </RecapCard>
      ) : null}
    </>
  )
}

export const freeFormat: ActivityFormatDefinition = {
  format: 'free',
  color: 'var(--text3)',
  Live,
  LiveAction,
  Fields,
  fieldsError: freeFieldsError,
  Imprint: ({ activity, size }) => (
    <div style={{ width: size, height: size }}>
      <Orbit dots={activityDots(activity)} core="var(--surface2)" />
    </div>
  ),
  Recap,
  buildResult: buildFreeResult,
  summary: freeSummary,
  stats: freeStats,
}
