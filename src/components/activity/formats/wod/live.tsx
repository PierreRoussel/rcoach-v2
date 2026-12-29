import { useEffect } from 'react'

import type { LiveProps } from '@/components/activity/formats/contract'
import { useWodCues } from '@/components/activity/formats/wod/cues'
import { DOUBLE_TAP_SECONDS, instantAt, ROUND } from '@/components/activity/formats/wod/logic'
import {
  endSeconds,
  formatAmount,
  intervalPhase,
  isStepped,
  planLabel,
  readPlan,
  repsInRound,
  targetMarks,
  type WodMove,
  type WodPlan,
} from '@/components/activity/formats/wod/plan'
import { RoundRing } from '@/components/activity/formats/wod/RoundRing'
import { BigNumber, LiveActionButton } from '@/components/activity/parts'
import { formatClock } from '@/lib/activity/format'
import { activityMarks, splitDurations } from '@/lib/activity/session'
import type { ActivityDraft } from '@/lib/activity/types'
import { countLabel } from '@/lib/i18n/plural'
import { notifyRestComplete } from '@/lib/workout/timer-haptics'
import { cn } from '@/lib/utils'

function useWod(draft: ActivityDraft, seconds: number) {
  const plan = readPlan(draft.setup)
  const marks = activityMarks(draft.events, ROUND)
  return { plan, rounds: splitDurations(marks), current: seconds - (marks.at(-1)?.t ?? 0), target: targetMarks(plan) }
}

function moveText(move: WodMove, round: number): string {
  const amount = formatAmount(repsInRound(move, round), move.unit)
  // « 100 Wall balls », mais « SkiErg 1 000 m ».
  const parts = move.unit === 'reps' ? [amount, move.name] : [move.name, amount]
  return [...parts, move.kg ? `(${move.kg.toLocaleString('fr-FR')} kg)` : ''].filter(Boolean).join(' ')
}

function Moves({ plan, round }: { plan: WodPlan; round: number }) {
  if (plan.moves.length === 0) return null
  return (
    <ul
      aria-label="Un tour"
      tabIndex={plan.moves.length > 3 ? 0 : undefined}
      className="mx-auto max-h-[max(96px,24dvh)] max-w-full space-y-1 overflow-y-auto outline-none focus-visible:outline-3 focus-visible:outline-focus"
    >
      {plan.moves.map((move, index) => (
        <li key={index} className="flex items-baseline gap-3 text-xl font-bold leading-tight">
          <span className="min-w-10 shrink-0 text-right text-(--sport)">
            {formatAmount(repsInRound(move, round), move.unit)}
          </span>
          <span className="min-w-0 [overflow-wrap:anywhere]">
            {move.name}
            {move.kg ? (
              <span className="ml-2 text-sm font-normal text-text2">{move.kg.toLocaleString('fr-FR')} kg</span>
            ) : null}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** Tabata : le panneau entier s'allume pendant l'effort, lisible à trois mètres. */
function Intervals({ plan, seconds }: { plan: WodPlan; seconds: number }) {
  const { index, work, left } = intervalPhase(plan, seconds)
  const move = plan.moves[index % Math.max(1, plan.moves.length)]
  return (
    <div
      className={cn(
        'flex flex-1 flex-col justify-evenly gap-4 rounded-[28px] px-4 py-5 text-center',
        work ? 'bg-(--sport) text-bg' : 'bg-surface text-foreground',
      )}
      data-testid="wod-interval"
      data-phase={work ? 'work' : 'rest'}
    >
      <div>
        <p className="text-xl font-bold">
          {work ? 'Effort' : 'Repos'} {index + 1} sur {plan.sets}
        </p>
        <p className="mt-2 text-[clamp(104px,36vw,150px)] font-bold leading-none tracking-[-0.05em]">{left}</p>
        <p className="mt-2 min-h-7 text-xl font-bold [overflow-wrap:anywhere]">
          {work ? (move ? moveText(move, 0) : null) : 'Respire'}
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-1.5" aria-hidden>
        {Array.from({ length: plan.sets }, (_, item) => (
          <span
            key={item}
            className={cn(
              'h-6 min-w-2 max-w-10 flex-1 rounded-lg bg-current',
              item < index || (item === index && !work) ? '' : 'opacity-25',
            )}
          />
        ))}
      </div>
    </div>
  )
}

function Steps({ plan, done, current, seconds }: { plan: WodPlan; done: number; current: number; seconds: number }) {
  const step = plan.moves[Math.min(done, plan.moves.length - 1)]!
  const next = plan.moves[done + 1]
  return (
    <>
      <div className="text-center">
        <p className="text-[clamp(60px,21vw,88px)] font-bold leading-none tracking-[-0.045em]">{formatClock(seconds)}</p>
        <p className="mt-2 text-sm text-text2">étape en cours : {formatClock(current)}</p>
      </div>
      <div className="text-center" aria-live="polite">
        <p className="text-xl font-bold text-(--sport)">
          Étape {Math.min(done + 1, plan.moves.length)} sur {plan.moves.length}
        </p>
        <p className="mt-1 text-[28px] font-bold leading-[1.15] [overflow-wrap:anywhere]">{moveText(step, 0)}</p>
        <p className="mt-1.5 text-sm text-text2">{next ? `Ensuite : ${moveText(next, 0)}` : 'Dernière étape'}</p>
      </div>
      <div className="grid grid-cols-8 gap-1.5" aria-hidden>
        {plan.moves.map((_, index) => (
          <span key={index} className={cn('h-4 rounded-md bg-(--sport)', index < done ? '' : 'opacity-25')} />
        ))}
      </div>
    </>
  )
}

export function Live({ draft, seconds, startsIn, paused, undoMark, finish }: LiveProps) {
  const { plan, rounds, current, target } = useWod(draft, seconds)
  const end = endSeconds(plan)
  const stepped = isStepped(plan)
  const over = end !== null && seconds >= end && !paused && startsIn === 0
  useWodCues(plan, seconds, startsIn)

  useEffect(() => {
    if (!over || end === null) return
    notifyRestComplete()
    finish(instantAt(draft.events, end) ?? undefined)
  }, [over, end, draft.events, finish])

  const title = <p className="text-center text-sm font-semibold text-text2">{plan.name || planLabel(plan)}</p>
  if (startsIn > 0) {
    return (
      <>
        {title}
        <BigNumber value={startsIn} label="Prépare-toi" />
        {stepped ? <p className="text-center text-xl font-bold">{moveText(plan.moves[0]!, 0)}</p> : <Moves plan={plan} round={0} />}
      </>
    )
  }
  if (plan.type === 'tabata') return <Intervals plan={plan} seconds={seconds} />

  const undo =
    rounds.length > 0 ? (
      <button
        type="button"
        onClick={() => undoMark(ROUND)}
        className="mx-auto min-h-11 rounded-xl px-3 text-sm font-semibold text-text2 underline underline-offset-4 outline-none focus-visible:outline-3 focus-visible:outline-focus"
      >
        {stepped ? 'Annuler la dernière étape' : 'Annuler le dernier tour'}
      </button>
    ) : null

  if (stepped) {
    return (
      <>
        <Steps plan={plan} done={rounds.length} current={current} seconds={seconds} />
        {undo}
      </>
    )
  }

  const amrap = plan.type === 'amrap' && end !== null
  // For time : une part égale par tour prévu. Sinon, chaque arc dure ce qu'a duré son tour.
  const ring =
    target === null
      ? { rounds, current, total: end ?? seconds }
      : { rounds: rounds.map(() => 1), current: rounds.length < target ? 0.5 : 0, total: target }
  return (
    <>
      {title}
      <div className="relative mx-auto aspect-square w-[min(290px,30dvh,100%)]">
        <RoundRing {...ring} />
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <p className="text-[clamp(40px,7dvh,56px)] font-bold leading-none tracking-[-0.04em]">
            {formatClock(amrap ? Math.max(0, end - seconds) : seconds)}
          </p>
          <p className="mt-2 text-xl font-bold text-(--sport)" aria-live="polite">
            {target === null
              ? countLabel(rounds.length, 'tour', 'tours')
              : `Tour ${Math.min(rounds.length + 1, target)} sur ${target}`}
          </p>
          <p className="mt-1 text-sm text-text2">ce tour : {formatClock(current)}</p>
        </div>
      </div>
      {plan.moves.length > 0 || undo ? (
        <div className="flex flex-col gap-1">
          <Moves plan={plan} round={rounds.length} />
          {undo}
        </div>
      ) : null}
    </>
  )
}

export function LiveAction({ draft, seconds, startsIn, paused, mark, finish }: LiveProps) {
  const { plan, rounds, current, target } = useWod(draft, seconds)
  if (plan.type === 'tabata') return null
  const last = target !== null && rounds.length >= target - 1

  function press() {
    if (target === null || rounds.length < target) {
      // Deux appuis rapprochés : le second est un rebond.
      if (rounds.length > 0 && current < DOUBLE_TAP_SECONDS) return
      mark(ROUND)
    }
    if (last) finish()
  }

  return (
    <LiveActionButton disabled={paused || startsIn > 0} onClick={press}>
      {last ? 'Fini !' : isStepped(plan) ? 'Étape finie' : 'Tour fini'}
    </LiveActionButton>
  )
}
