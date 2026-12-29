import type { ProgramTemplateSnapshot } from '@/lib/coach/program-snapshot'
import type { LiveStepState } from '@/lib/group-class/live/types'
import { plural } from '@/lib/group-class/labels'
import { DEFAULT_EMOM_INTERVAL_SECONDS } from '@/lib/workout/session-mode'

/** Programme et chrono d'un live. Tout se calcule depuis l'heure de l'étape : chaque appareil affiche la même chose. */

type Phase = { kind: 'work' | 'rest'; seconds: number; round: number; name: string; exerciseId: string | null; detail: string }

export type LiveStep = {
  name: string
  exerciseId: string | null
  /** « 6 × 40 s ». */
  detail: string
  rounds: number
  roundLabel: 'Tour' | 'Minute' | 'Intervalle'
  /** Vide : l'exercice se compte en répétitions, le coach décide quand passer à la suite. */
  phases: Phase[]
}

/** « 40 s », « 5 min ». */
export function secondsLabel(seconds: number): string {
  return seconds >= 120 && seconds % 60 === 0 ? `${seconds / 60}\u00a0min` : `${seconds}\u00a0s`
}

/** « 0:24 ». Au-delà d'une heure : « 1:02:03 ». */
export function clockLabel(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds))
  const minutes = Math.floor(total / 60)
  const rest = String(total % 60).padStart(2, '0')
  if (minutes < 60) return `${minutes}:${rest}`
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${rest}`
}

export function buildLiveSteps(program: ProgramTemplateSnapshot | null | undefined): LiveStep[] {
  const exercises = program?.exercises ?? []
  if (!program || exercises.length === 0) return []

  if (program.sessionMode === 'emom') {
    const interval = program.emomIntervalSeconds || DEFAULT_EMOM_INTERVAL_SECONDS
    const rounds = Math.min(240, Math.max(1, Math.floor(((program.emomTotalMinutes || exercises.length) * 60) / interval)))
    return [
      {
        name: 'EMOM',
        exerciseId: null,
        detail: secondsLabel(rounds * interval),
        rounds,
        roundLabel: interval === 60 ? 'Minute' : 'Intervalle',
        phases: Array.from({ length: rounds }, (_, index) => {
          const exercise = exercises[index % exercises.length]
          const reps = exercise.sets[0]?.reps
          return {
            kind: 'work',
            seconds: interval,
            round: index + 1,
            name: exercise.exerciseName,
            exerciseId: exercise.exerciseId,
            detail: reps ? `${reps}\u00a0rép.` : '',
          }
        }),
      },
    ]
  }

  return exercises.map((exercise) => {
    const work = exercise.sets.filter((set) => set.setType !== 'warmup')
    const sets = work.length > 0 ? work : exercise.sets
    const base = { name: exercise.exerciseName, exerciseId: exercise.exerciseId, roundLabel: 'Tour' as const }
    const timed = sets.length > 0 && sets.every((set) => (set.durationSeconds ?? 0) > 0)
    if (!timed) {
      const reps = sets[0]?.reps
      const amount = reps ? `${reps}\u00a0rép.` : ''
      const detail =
        sets.length > 1
          ? amount
            ? `${sets.length}\u00a0× ${amount}`
            : plural(sets.length, 'série')
          : amount
      return { ...base, detail, rounds: Math.max(1, sets.length), phases: [] }
    }
    const phases = sets.flatMap((set, index): Phase[] => {
      const line = { round: index + 1, name: exercise.exerciseName, exerciseId: exercise.exerciseId, detail: '' }
      const last = index === sets.length - 1
      return [
        { ...line, kind: 'work', seconds: set.durationSeconds! },
        ...(!last && set.restSeconds > 0 ? [{ ...line, kind: 'rest' as const, seconds: set.restSeconds }] : []),
      ]
    })
    const amount = secondsLabel(sets[0].durationSeconds!)
    return { ...base, detail: sets.length > 1 ? `${sets.length}\u00a0× ${amount}` : amount, rounds: sets.length, phases }
  })
}

export type LiveMoment = {
  index: number
  /** « Prépare-toi », effort, repos, bloc écoulé, ou programme fini. */
  state: 'ready' | 'work' | 'rest' | 'open' | 'over' | 'done'
  name: string
  exerciseId: string | null
  detail: string
  /** « Tour 3 sur 6 ». */
  round: string
  /** Temps restant, ou écoulé quand l'exercice se compte en répétitions. */
  seconds: number
  countdown: boolean
  /** De 0 à 1 dans la phase en cours. */
  progress: number | null
  next: { name: string; exerciseId: string | null; detail: string } | null
  paused: boolean
}

/** Ce que l'écran affiche à l'instant `now` (heure du serveur). */
export function liveMoment(steps: LiveStep[], state: LiveStepState | null, now: number): LiveMoment | null {
  if (!state || steps.length === 0) return null
  const paused = Boolean(state.paused_at)
  const step = steps[state.index]
  if (!step) {
    return {
      index: steps.length, state: 'done', name: 'Programme terminé', exerciseId: null, detail: '', round: '',
      seconds: 0, countdown: false, progress: null, next: null, paused,
    }
  }
  const elapsed = ((state.paused_at ? Date.parse(state.paused_at) : now) - Date.parse(state.at)) / 1000
  const following = steps[state.index + 1]
  const nextStep = following
    ? { name: following.name, exerciseId: following.exerciseId, detail: following.detail }
    : null
  const base = { index: state.index, name: step.name, exerciseId: step.exerciseId, detail: step.detail, paused }

  if (elapsed < 0) {
    const [first] = step.phases
    return {
      ...base,
      name: first?.name ?? step.name,
      exerciseId: first?.exerciseId ?? step.exerciseId,
      state: 'ready',
      round: 'Prépare-toi',
      seconds: Math.ceil(-elapsed),
      countdown: true,
      progress: null,
      next: nextStep,
    }
  }

  if (step.phases.length === 0) {
    return {
      ...base, state: 'open', round: step.detail, detail: '', seconds: Math.floor(elapsed),
      countdown: false, progress: null, next: nextStep,
    }
  }

  let from = 0
  for (const [position, phase] of step.phases.entries()) {
    if (elapsed < from + phase.seconds) {
      const after = step.phases[position + 1]
      return {
        ...base,
        name: phase.kind === 'rest' ? 'Repos' : phase.name,
        exerciseId: phase.kind === 'rest' ? null : phase.exerciseId,
        detail: phase.detail,
        state: phase.kind,
        round: step.rounds > 1 ? `${step.roundLabel} ${phase.round} sur ${step.rounds}` : '',
        seconds: Math.ceil(from + phase.seconds - elapsed),
        countdown: true,
        progress: (elapsed - from) / phase.seconds,
        next: after
          ? after.kind === 'rest'
            ? { name: 'Repos', exerciseId: null, detail: secondsLabel(after.seconds) }
            : { name: after.name, exerciseId: after.exerciseId, detail: after.detail || secondsLabel(after.seconds) }
          : nextStep,
      }
    }
    from += phase.seconds
  }
  return { ...base, state: 'over', round: 'Terminé', seconds: 0, countdown: true, progress: 1, next: nextStep }
}
