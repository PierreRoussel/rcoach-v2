import { Check, ChevronRight, Info, Play } from 'lucide-react'
import { useState, type ReactNode } from 'react'

import { ExerciseBodyMap } from '@/components/workout/ExerciseBodyMap'
import { ExerciseDetailDrawer } from '@/components/workout/ExerciseDetailDrawer'
import { ExerciseStepIllustration } from '@/components/workout/ExerciseStepIllustration'
import { Button } from '@/components/ui/button'
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer'
import { UnitInput } from '@/components/ui/unit-input'
import { Pill } from '@/design-system'
import { useExerciseContent } from '@/hooks/useExerciseContent'
import { useExerciseLocale } from '@/hooks/useExerciseLocale'
import { useActiveWorkoutStore, type ActiveExerciseEntry } from '@/lib/workout/active-store'
import { getExerciseIllustration } from '@/lib/workout/exercise-illustrations'
import { getSupersetMemberIndices } from '@/lib/workout/exercise-superset'
import { getExerciseTrackingKind, isHoldCapableExercise } from '@/lib/workout/exercise-tracking'
import { SAFE_AREA_BOTTOM } from '@/lib/workout/fab-layout'
import { missingField, setMetrics, type SetMetric } from '@/lib/workout/session-view'
import { formatSetTargetHints } from '@/lib/workout/set-prescription'
import { getLastSetSummary, historyLineKeys, type TemplateSetHistory } from '@/lib/workout/template-set-history'
import { vibrateSoftTick } from '@/lib/workout/timer-haptics'
import { buildCircuitSteps, countCompletedSets, countPlannedSets, findNextStepIndexAfter, getExerciseInstanceDisplayName } from '@/lib/workout/workout-circuit'
import { cn } from '@/lib/utils'

const EFFORTS = [
  { rpe: 6, label: 'Facile', reserve: 'encore 4 répétitions possibles' },
  { rpe: 7, label: 'Bien', reserve: 'encore 3 répétitions possibles' },
  { rpe: 8, label: 'Dur', reserve: 'encore 2 répétitions possibles' },
  { rpe: 9, label: 'Très dur', reserve: 'encore 1 répétition possible' },
  { rpe: 10, label: 'À fond', reserve: 'plus aucune répétition possible' },
] as const

const FIELD_LABELS: Record<SetMetric['field'], { title: string; unit: string }> = {
  weightKg: { title: 'Quelle charge ?', unit: 'kg' },
  reps: { title: 'Combien de répétitions ?', unit: 'reps' },
  durationSeconds: { title: 'Combien de secondes ?', unit: 's' },
}

type Props = {
  menu: ReactNode
  history?: TemplateSetHistory
  listOpen: boolean
  onListOpenChange: (open: boolean) => void
  onFinish: () => void
  onOpenFull: () => void
}

const trackingOf = (exercise: ActiveExerciseEntry) => ({
  name: exercise.exerciseName,
  equipment: exercise.equipment ?? null,
  tracking_mode: exercise.trackingMode,
})

function Dock({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-30">
      <div
        className="mx-auto max-w-lg rounded-t-[20px] border-t border-line bg-surface px-5 pt-3.5"
        style={{ paddingBottom: `calc(20px + ${SAFE_AREA_BOTTOM})` }}
      >
        {children}
      </div>
    </div>
  )
}

/** Vue simplifiée : un exercice à la fois, chiffres en lecture seule, même store que la vue complète. */
export function SimpleWorkoutView({ menu, history, listOpen, onListOpenChange, onFinish, onOpenFull }: Props) {
  const exercises = useActiveWorkoutStore((state) => state.exercises)
  const lastCompletedStep = useActiveWorkoutStore((state) => state.lastCompletedStep)
  const isResting = useActiveWorkoutStore((state) => state.isResting)
  const isHolding = useActiveWorkoutStore((state) => state.isHolding)
  const updatePlannedSet = useActiveWorkoutStore((state) => state.updatePlannedSet)
  const completeStep = useActiveWorkoutStore((state) => state.completeStep)
  const uncompleteStep = useActiveWorkoutStore((state) => state.uncompleteStep)
  const startHold = useActiveWorkoutStore((state) => state.startHold)
  const locale = useExerciseLocale()
  const [chosenIndex, setChosenIndex] = useState<number | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [asked, setAsked] = useState<{ field: SetMetric['field']; value: string } | null>(null)

  const steps = buildCircuitSteps(exercises)
  const nextIndex = findNextStepIndexAfter(steps, exercises, lastCompletedStep)
  const chosenSet = chosenIndex != null ? exercises[chosenIndex]?.sets.find((set) => !set.completedAt) : undefined
  const step =
    chosenIndex != null && chosenSet
      ? { exerciseIndex: chosenIndex, setIndex: chosenSet.setIndex }
      : nextIndex != null
        ? steps[nextIndex] ?? null
        : null
  const exercise = step ? exercises[step.exerciseIndex] : undefined
  const set = step ? exercise?.sets[step.setIndex] : undefined
  const { data: content } = useExerciseContent(exercise?.exerciseId)

  const header = (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1 space-y-2">
        <p className="text-sm font-semibold text-text2">
          {step ? `Exercice ${step.exerciseIndex + 1} sur ${exercises.length}` : 'Séance terminée'}
        </p>
        <div className="flex gap-1" aria-hidden>
          {exercises.map((line, index) => {
            const ratio = line.sets.filter((entry) => entry.completedAt).length / Math.max(1, line.sets.length)
            return (
              <span key={line.lineKey ?? index} className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface2">
                <span className="block h-full bg-accent-ui" style={{ width: `${ratio * 100}%` }} />
              </span>
            )
          })}
        </div>
      </div>
      {menu}
    </div>
  )

  const list = (
    <Drawer open={listOpen} onOpenChange={onListOpenChange}>
      <DrawerContent className="max-h-[85vh] rounded-t-3xl px-0">
        <DrawerHeader className="px-5 text-left">
          <DrawerTitle className="font-bold">Tous les exercices</DrawerTitle>
          <DrawerDescription>Machine occupée ? Touchez un autre exercice pour le faire maintenant.</DrawerDescription>
        </DrawerHeader>
        <ul className="overflow-y-auto px-5 pb-8">
          {exercises.map((line, index) => {
            const done = line.sets.filter((entry) => entry.completedAt).length
            const complete = done === line.sets.length
            const current = index === step?.exerciseIndex
            return (
              <li key={line.lineKey ?? index}>
                <button
                  type="button"
                  disabled={complete}
                  aria-current={current ? 'step' : undefined}
                  className={cn('flex min-h-14 w-full items-center gap-3 rounded-xl px-3 text-left', current && 'bg-surface2')}
                  onClick={() => {
                    setChosenIndex(index)
                    onListOpenChange(false)
                  }}
                >
                  <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-full text-[13px] font-bold', complete ? 'bg-sage text-bg' : 'bg-surface2 text-text2')}>
                    {complete ? <Check className="size-4" strokeWidth={2.5} aria-label="Terminé" /> : index + 1}
                  </span>
                  <span className={cn('min-w-0 flex-1 truncate text-[15px] font-semibold', complete && 'text-text2')}>
                    {getExerciseInstanceDisplayName(exercises, index, locale)}
                  </span>
                  <span className="text-[13px] text-text2">{done}/{line.sets.length} séries</span>
                </button>
              </li>
            )
          })}
        </ul>
      </DrawerContent>
    </Drawer>
  )

  // Maintien : la note arrive après le chrono, à la place de la figure.
  const heldLine = lastCompletedStep ? exercises[lastCompletedStep.exerciseIndex] : undefined
  const heldSet = lastCompletedStep ? heldLine?.sets[lastCompletedStep.setIndex] : undefined
  const askEffortAfterHold =
    (isResting || !step) && heldLine && heldSet && heldSet.rpe == null &&
    isHoldCapableExercise(trackingOf(heldLine)) && lastCompletedStep?.setIndex === heldLine.sets.length - 1
  const effortButtons = (onPick: (rpe: number) => void) => (
    <div className="grid grid-cols-5 gap-2">
      {EFFORTS.map(({ rpe, label, reserve }) => (
        <button
          key={rpe}
          type="button"
          aria-label={`Effort ${rpe} sur 10, ${label.toLowerCase()} : ${reserve}`}
          className="flex min-h-[68px] flex-col items-center justify-center gap-0.5 rounded-2xl bg-cta text-cta-fg outline-none transition-transform active:scale-[0.97] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus motion-reduce:active:scale-100"
          onClick={() => onPick(rpe)}
        >
          <span className="text-xl font-bold leading-none tabular-nums">{rpe}</span>
          <span className="text-xs font-semibold leading-tight">{label}</span>
        </button>
      ))}
    </div>
  )

  const heldEffort = askEffortAfterHold ? (
    <section className="space-y-3 rounded-[20px] bg-surface px-5 py-5 text-left">
      <p className="text-base font-bold">
        {getExerciseInstanceDisplayName(exercises, lastCompletedStep!.exerciseIndex, locale)} : c’était comment ?
      </p>
      {effortButtons((rpe) => void updatePlannedSet(lastCompletedStep!.exerciseIndex, lastCompletedStep!.setIndex, { rpe }))}
    </section>
  ) : null

  if (!step || !exercise || !set) {
    const empty = exercises.length === 0
    return (
      <div className="space-y-5 pb-28">
        {header}
        {heldEffort}
        <div className="flex min-h-[45svh] flex-col items-center justify-center gap-3 text-center">
          {empty ? null : (
            <span className="flex size-20 items-center justify-center rounded-full bg-sage text-bg">
              <Check className="size-10" strokeWidth={2.5} aria-hidden />
            </span>
          )}
          <h1 className="text-[28px] font-bold">{empty ? 'Aucun exercice' : 'C’est fait !'}</h1>
          <p className="text-text2">
            {empty
              ? 'Ajoutez vos exercices dans la vue complète, puis revenez ici.'
              : `${countCompletedSets(exercises)} séries validées sur ${countPlannedSets(exercises)}.`}
          </p>
        </div>
        <Dock>
          <Button type="button" variant="pill" className="w-full" onClick={empty ? onOpenFull : onFinish}>
            {empty ? 'Ouvrir la vue complète' : 'Terminer la séance'}
          </Button>
        </Dock>
        {list}
      </div>
    )
  }

  const { exerciseIndex, setIndex } = step
  const name = getExerciseInstanceDisplayName(exercises, exerciseIndex, locale)
  const kind = getExerciseTrackingKind(trackingOf(exercise))
  const hold = isHoldCapableExercise(trackingOf(exercise))
  const metrics = setMetrics(set, kind)
  const isLast = setIndex === exercise.sets.length - 1
  const askEffort = isLast && set.rpe == null && !hold
  const illustration = getExerciseIllustration(exercise.exerciseName, exercise.equipment)
  const previous = history ? getLastSetSummary(history, historyLineKeys(exercises)[exerciseIndex], setIndex) : null
  const hints = formatSetTargetHints(set)
  const advice = exercise.coachOverlay?.coachComment || exercise.notes
  const members = exercise.supersetId != null ? getSupersetMemberIndices(exercises, exercise.supersetId) : []

  function validate(rpe?: number) {
    const missing = missingField(set!, kind)
    if (missing) {
      const current = set![missing]
      setAsked({ field: missing, value: current != null ? String(current) : '' })
      if (rpe != null) void updatePlannedSet(exerciseIndex, setIndex, { rpe })
      return
    }
    vibrateSoftTick()
    setChosenIndex(null)
    void completeStep(exerciseIndex, setIndex, rpe != null ? { rpe } : undefined)
  }

  function answerMissing() {
    if (!asked) return
    const value = Number.parseFloat(asked.value.replace(',', '.'))
    if (!Number.isFinite(value) || value < 0) return
    setAsked(null)
    vibrateSoftTick()
    setChosenIndex(null)
    void completeStep(exerciseIndex, setIndex, { [asked.field]: value })
  }

  return (
    <div className={cn('flex flex-col gap-3', isResting || isHolding ? 'pb-40' : askEffort ? 'pb-36' : 'pb-24')}>
      {header}

      {heldEffort ?? <div className="simple-workout-figure flex items-center justify-center overflow-hidden rounded-[20px] bg-muted">
        {illustration ? (
          <div className={cn('w-full', illustration.wide && 'simple-workout-figure--wide', illustration.steps.length === 1 && 'simple-workout-figure--one')}>
            <ExerciseStepIllustration illustration={illustration} exerciseName={name} />
          </div>
        ) : (
          <div className="simple-workout-figure--map w-full p-3">
            <ExerciseBodyMap muscleGroup={exercise.muscleGroup} secondaryMuscleGroups={exercise.secondaryMuscleGroups} />
          </div>
        )}
      </div>}

      <div>
        {members.length > 1 ? (
          <Pill tone="secondary" className="mb-1.5">
            Superset {members.indexOf(exerciseIndex) + 1} sur {members.length}
          </Pill>
        ) : null}
        <h1 className="line-clamp-2 text-2xl font-bold leading-tight tracking-[-0.01em]">{name}</h1>
        <button
          type="button"
          className="mt-1 flex min-h-11 w-full items-start gap-2 text-left text-sm leading-snug text-text2 outline-none focus-visible:outline-3 focus-visible:outline-focus"
          aria-label="Voir la technique complète"
          onClick={() => setDetailOpen(true)}
        >
          <span className={cn('line-clamp-3 min-w-0 flex-1', askEffort ? '[@media(max-height:700px)]:line-clamp-1' : '[@media(max-height:700px)]:line-clamp-2')}>
            {content?.coaching_cues?.execution ?? 'Touchez pour voir la technique.'}
          </span>
          <Info className="mt-0.5 size-4 shrink-0 text-brand-accent" aria-hidden />
        </button>
        {advice ? (
          <p className="mt-1 line-clamp-2 rounded-xl bg-surface2 [@media(max-height:700px)]:line-clamp-1 [@media(max-height:700px)]:py-1 px-3 py-2 text-[13px] leading-snug">
            <span className="font-semibold">Consigne : </span>
            {advice}
          </p>
        ) : null}
      </div>

      <section aria-label={`Série ${setIndex + 1} sur ${exercise.sets.length}`} className="rounded-[20px] bg-surface px-5 py-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-semibold text-text2">
            {set.setType === 'warmup' ? 'Échauffement · ' : ''}Série {setIndex + 1} sur {exercise.sets.length}
          </p>
          <div className="-mr-2 flex">
            {exercise.sets.map((entry) =>
              entry.completedAt ? (
                <button
                  key={entry.setIndex}
                  type="button"
                  aria-label={`Dévalider la série ${entry.setIndex + 1}`}
                  className="flex h-11 w-8 items-center justify-center"
                  onClick={() => {
                    setChosenIndex(exerciseIndex)
                    void uncompleteStep(exerciseIndex, entry.setIndex)
                  }}
                >
                  <span className="flex size-6 items-center justify-center rounded-full bg-sage text-bg">
                    <Check className="size-3.5" strokeWidth={3} aria-hidden />
                  </span>
                </button>
              ) : (
                <span key={entry.setIndex} aria-hidden className="flex h-11 w-8 items-center justify-center">
                  <span className={cn('size-6 rounded-full border-2', entry.setIndex === setIndex ? 'border-accent-ui' : 'border-line-strong')} />
                </span>
              ),
            )}
          </div>
        </div>
        <div className="mt-1 flex items-baseline gap-5">
          {metrics.map((metric) => (
            <p key={metric.field} className="text-5xl font-bold leading-none tracking-[-0.03em] tabular-nums">
              {metric.value}
              <span className="ml-1.5 text-lg font-semibold tracking-normal text-text2">{metric.unit}</span>
            </p>
          ))}
        </div>
        {previous || hints.reps || hints.extras.length ? (
          <p className="mt-2 text-[13px] text-text2">
            {[hints.reps ? `Objectif ${hints.reps}` : null, ...hints.extras, previous ? `La dernière fois : ${previous}` : null]
              .filter(Boolean)
              .join(' · ')}
          </p>
        ) : null}
      </section>

      {!isResting && !isHolding ? (
        <Dock>
          {askEffort ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-base font-bold">Dernière série finie ?</p>
                  <p className="text-[13px] text-text2">Touchez votre ressenti, ça la valide.</p>
                </div>
                <button type="button" className="-mr-2 min-h-11 shrink-0 px-2 text-sm font-semibold text-brand-accent" onClick={() => validate()}>
                  Sans noter
                </button>
              </div>
              {effortButtons((rpe) => validate(rpe))}
            </div>
          ) : (
            <Button
              type="button"
              variant="pill"
              className="w-full"
              onClick={() => (hold ? startHold(exerciseIndex, setIndex) : validate())}
            >
              {hold ? <Play className="size-5" aria-hidden /> : <Check className="size-5" strokeWidth={2.5} aria-hidden />}
              {hold ? 'Démarrer le chrono' : 'Valider la série'}
            </Button>
          )}
        </Dock>
      ) : null}

      <Drawer open={asked != null} onOpenChange={(open) => !open && setAsked(null)}>
        <DrawerContent className="rounded-t-3xl px-0">
          {asked ? (
            <form
              className="space-y-4 px-5 pb-8"
              onSubmit={(event) => {
                event.preventDefault()
                answerMissing()
              }}
            >
              <DrawerHeader className="px-0 text-left">
                <DrawerTitle className="font-bold">{FIELD_LABELS[asked.field].title}</DrawerTitle>
                <DrawerDescription>
                  {asked.field === 'reps' && set.isAmrap
                    ? 'Cette série se fait au maximum : notez ce que vous avez réussi.'
                    : 'La séance ne le prévoit pas. Les séries suivantes reprendront ce chiffre.'}
                </DrawerDescription>
              </DrawerHeader>
              <UnitInput
                inputMode="decimal"
                aria-label={FIELD_LABELS[asked.field].title}
                unit={FIELD_LABELS[asked.field].unit}
                value={asked.value}
                onChange={(event) => setAsked({ ...asked, value: event.target.value })}
              />
              <Button type="submit" variant="pill" className="w-full">
                Valider la série
                <ChevronRight className="size-5" aria-hidden />
              </Button>
            </form>
          ) : null}
        </DrawerContent>
      </Drawer>
      <ExerciseDetailDrawer open={detailOpen} onOpenChange={setDetailOpen} exercise={exercise} />
      {list}
    </div>
  )
}
