import type { DistanceSetup } from '@/components/activity/formats/distance/setup'

export type StepKind = 'warm' | 'fast' | 'rest' | 'cool'
/** Une étape a une durée, ou des mètres que l'on valide à la main. */
export type PlanStep = { kind: StepKind; seconds?: number; meters?: number; rep?: number }
/** Étape faite, telle qu'enregistrée. */
export type StepDone = { kind: StepKind; s: number; m?: number }

const REST_NAMES = { warm: 'Échauffement', rest: 'Récup', cool: 'Retour au calme' } as const

export function stepName(step: PlanStep, reps: number): string {
  return step.kind === 'fast' ? `Vite ${step.rep} sur ${reps}` : REST_NAMES[step.kind]
}

/** Un appui juste après un changement visait l'étape précédente. */
export const IGNORE_SECONDS = 2

type PlanSetup = Pick<DistanceSetup, 'warm' | 'reps' | 'workKind' | 'workS' | 'workM' | 'rest' | 'cool'>

export function buildPlan(setup: PlanSetup): PlanStep[] {
  const steps: PlanStep[] = []
  if (setup.warm > 0) steps.push({ kind: 'warm', seconds: setup.warm })
  for (let rep = 1; rep <= setup.reps; rep += 1) {
    steps.push({
      kind: 'fast',
      rep,
      ...(setup.workKind === 'distance' ? { meters: setup.workM } : { seconds: setup.workS }),
    })
    if (rep < setup.reps && setup.rest > 0) steps.push({ kind: 'rest', seconds: setup.rest })
  }
  if (setup.cool > 0) steps.push({ kind: 'cool', seconds: setup.cool })
  return steps
}

const REST_NAMES = { warm: 'Échauffement', rest: 'Récup', cool: 'Retour au calme' } as const

export function stepName(step: PlanStep, reps: number): string {
  return step.kind === 'fast' ? `Vite ${step.rep} sur ${reps}` : REST_NAMES[step.kind]
}

export type PlanPosition = {
  /** Étape en cours ; égal à la longueur du plan quand tout est fait. */
  index: number
  /** Secondes passées dans l'étape en cours. */
  elapsed: number
  done: StepDone[]
  /** Dernier appui pris en compte (s), pour pouvoir l'annuler. */
  lastTap: number | null
}

/**
 * Où en est-on après `seconds` ? Déduit du seul temps actif et des appuis : une app fermée ou un
 * écran verrouillé retrouve la bonne étape.
 */
export function planPosition(plan: readonly PlanStep[], taps: ReadonlyArray<{ t: number }>, seconds: number): PlanPosition {
  const done: StepDone[] = []
  let start = 0
  let lastTap: number | null = null
  for (const [index, step] of plan.entries()) {
    const tap = taps.find(({ t }) => t >= start + IGNORE_SECONDS)?.t ?? Infinity
    const end = Math.min(step.seconds === undefined ? Infinity : start + step.seconds, tap)
    if (end > seconds) return { index, elapsed: seconds - start, done, lastTap }
    if (end === tap) lastTap = tap
    done.push({ kind: step.kind, s: end - start, ...(step.meters ? { m: step.meters } : {}) })
    start = end
  }
  return { index: plan.length, elapsed: seconds - start, done, lastTap }
}

/** Étapes à enregistrer, dont celle interrompue par « Terminer » (sans ses mètres, jamais atteints). */
export function stepsDone(setup: PlanSetup, taps: ReadonlyArray<{ t: number }>, seconds: number): StepDone[] {
  const plan = buildPlan(setup)
  const { index, elapsed, done } = planPosition(plan, taps, seconds)
  const current = plan[index]
  return current && elapsed > 0 ? [...done, { kind: current.kind, s: elapsed }] : done
}
