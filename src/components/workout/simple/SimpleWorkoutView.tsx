import { Check, ChevronRight, Info, Play } from 'lucide-react'
import { useState, type ReactNode } from 'react'

import { ActiveWorkoutHoldTimerOverlay } from '@/components/workout/ActiveWorkoutHoldTimerOverlay'
import { ActiveWorkoutRestTimerOverlay } from '@/components/workout/ActiveWorkoutRestTimerOverlay'
import { ExerciseDetailDrawer } from '@/components/workout/ExerciseDetailDrawer'
import { SetAnnouncer } from '@/components/workout/SetAnnouncer'
import { BigNumbers, EffortScale, FigureStage, FigureThumb, SetPills, SimpleHeader } from '@/components/workout/simple/SimpleParts'
import { PanelButton } from '@/components/workout/simple/TimerPanel'
import { Button } from '@/components/ui/button'
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer'
import { UnitInput } from '@/components/ui/unit-input'
import { useExerciseContent, usePrefetchExerciseContents } from '@/hooks/useExerciseContent'
import { useExerciseLocale } from '@/hooks/useExerciseLocale'
import { useActiveWorkoutStore, type ActiveExerciseEntry } from '@/lib/workout/active-store'
import { getSupersetMemberIndices } from '@/lib/workout/exercise-superset'
import { getExerciseTrackingKind, isHoldCapableExercise } from '@/lib/workout/exercise-tracking'
import { SAFE_AREA_BOTTOM } from '@/lib/workout/fab-layout'
import { missingField, needsEffort, readableSet, setMetrics, type SetMetric } from '@/lib/workout/session-view'
import { formatSetTargetHints } from '@/lib/workout/set-prescription'
import { getLastSetSummary, historyLineKeys, type TemplateSetHistory } from '@/lib/workout/template-set-history'
import { vibrateSoftTick } from '@/lib/workout/timer-haptics'
import { buildCircuitSteps, countCompletedSets, countPlannedSets, findNextStepIndexAfter, getExerciseInstanceDisplayName } from '@/lib/workout/workout-circuit'
import { cn } from '@/lib/utils'

const FIELD_LABELS: Record<SetMetric['field'], { title: string; unit: string }> = {
  weightKg: { title: 'Quelle charge ?', unit: 'kg' },
  reps: { title: 'Combien de répétitions ?', unit: 'reps' },
  durationSeconds: { title: 'Combien de secondes ?', unit: 's' },
}

type Props = {
  voice: boolean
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

/** Barre d'action, dans le flux de l'écran et toujours visible. */
function Dock({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-20 bg-bg px-5 pt-3" style={{ paddingBottom: `calc(20px + ${SAFE_AREA_BOTTOM})` }}>
      {children}
    </div>
  )
}

/** Vue simplifiée : un exercice à la fois, chiffres en lecture seule, même store que la vue complète. */
export function SimpleWorkoutView({ voice, menu, history, listOpen, onListOpenChange, onFinish, onOpenFull }: Props) {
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
  usePrefetchExerciseContents(exercises.map((line) => line.exerciseId))

  const ratios = exercises.map((line) => line.sets.filter((entry) => entry.completedAt).length / Math.max(1, line.sets.length))
  const header = (
    <SimpleHeader label={step ? `Exercice ${step.exerciseIndex + 1} sur ${exercises.length}` : 'Séance terminée'} ratios={ratios} menu={menu} />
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
                  className={cn('flex w-full items-center gap-3 rounded-[20px] p-2 pr-4 text-left', current && 'bg-surface2')}
                  onClick={() => {
                    setChosenIndex(index)
                    onListOpenChange(false)
                  }}
                >
                  <span className={cn('flex size-14 shrink-0 items-center justify-center rounded-2xl', complete ? 'bg-sage text-bg' : 'simple-stage')}>
                    {complete ? <Check className="size-6" strokeWidth={2.5} aria-label="Terminé" /> : <FigureThumb exercise={line} fallback={index + 1} />}
                  </span>
                  <span className={cn('line-clamp-2 min-w-0 flex-1 text-base leading-tight font-semibold', complete && 'text-text2')}>
                    {getExerciseInstanceDisplayName(exercises, index, locale)}
                  </span>
                  <span className="text-[15px] font-semibold tabular-nums text-text2">{done}/{line.sets.length}</span>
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
    (isResting || !step) && heldLine && heldSet && isHoldCapableExercise(trackingOf(heldLine)) && needsEffort(heldLine.sets, heldSet)
  const heldEffort = askEffortAfterHold ? (
    <section className="space-y-4">
      <p className="text-[22px] font-bold leading-tight">
        {getExerciseInstanceDisplayName(exercises, lastCompletedStep!.exerciseIndex, locale)} : c’était comment&nbsp;?
      </p>
      <EffortScale onPick={(rpe) => void updatePlannedSet(lastCompletedStep!.exerciseIndex, lastCompletedStep!.setIndex, { rpe })} />
    </section>
  ) : null

  const timers = (
    <>
      <ActiveWorkoutHoldTimerOverlay ring />
      <ActiveWorkoutRestTimerOverlay ring />
      <SetAnnouncer enabled={voice} step={step} />
    </>
  )

  if (!step || !exercise || !set) {
    if (exercises.length === 0) {
      return (
        <div className="simple-screen">
          <FigureStage name="">{header}</FigureStage>
          <div className="space-y-2 px-5 py-6">
            <h1 className="text-[28px] font-bold">Aucun exercice</h1>
            <p className="text-text2">Ajoutez vos exercices dans la vue complète, puis revenez ici.</p>
          </div>
          <Dock>
            <Button type="button" variant="pill" className="w-full" onClick={onOpenFull}>Ouvrir la vue complète</Button>
          </Dock>
          {list}
        </div>
      )
    }
    const volume = exercises.flatMap((line) => line.sets).reduce((sum, entry) => sum + (entry.completedAt ? (entry.weightKg ?? 0) * (entry.reps ?? 0) : 0), 0)
    const totals = [
      { value: `${countCompletedSets(exercises)}/${countPlannedSets(exercises)}`, unit: 'séries' },
      { value: String(exercises.length), unit: exercises.length > 1 ? 'exercices' : 'exercice' },
      ...(volume > 0 ? [{ value: Math.round(volume).toLocaleString('fr-FR'), unit: 'kg soulevés' }] : []),
    ]
    return (
      <div className={cn('simple-screen', !heldEffort && 'simple-rest')}>
        <div>{header}</div>
        {heldEffort ? <div className="px-5 pt-6">{heldEffort}</div> : null}
        <div className="flex flex-1 flex-col justify-center gap-8 px-5 py-8">
          <span className="flex size-24 items-center justify-center rounded-full bg-sage text-bg simple-finish-check">
            <Check className="size-12" strokeWidth={3} aria-hidden />
          </span>
          <h1 className="text-[64px] font-bold leading-[0.95] tracking-[-0.04em]">C’est fait&nbsp;!</h1>
          <dl className="flex flex-wrap gap-x-8 gap-y-4">
            {totals.map(({ value, unit }) => (
              <div key={unit} className="flex flex-col-reverse">
                <dt className="text-base font-semibold">{unit}</dt>
                <dd className="text-4xl font-bold tracking-[-0.03em] tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="flex px-5 pt-3" style={{ paddingBottom: `calc(20px + ${SAFE_AREA_BOTTOM})` }}>
          <PanelButton onClick={onFinish}>Terminer la séance</PanelButton>
        </div>
        {timers}
        {list}
      </div>
    )
  }

  const { exerciseIndex, setIndex } = step
  const name = getExerciseInstanceDisplayName(exercises, exerciseIndex, locale)
  const kind = getExerciseTrackingKind(trackingOf(exercise))
  const hold = isHoldCapableExercise(trackingOf(exercise))
  const metrics = setMetrics(set, kind)
  const askEffort = !hold && needsEffort(exercise.sets, set)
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

  const busy = isResting || isHolding
  const target = [hints.reps ? `Objectif ${hints.reps}` : null, ...hints.extras].filter(Boolean).join(' · ')

  return (
    <div className="simple-screen">
      <FigureStage key={exerciseIndex} exercise={exercise} name={name}>{header}</FigureStage>

      <div className={cn('px-5 pt-4', busy && 'pb-4')}>
        {busy && heldEffort ? heldEffort : (
          <>
            {members.length > 1 ? (
              <p className="mb-1 text-sm font-semibold text-brand-accent">Superset {members.indexOf(exerciseIndex) + 1} sur {members.length}</p>
            ) : null}
            <div className="flex items-start gap-2">
              <h1 className="line-clamp-2 min-w-0 flex-1 text-[28px] font-bold leading-[1.1] tracking-[-0.02em] [@media(max-height:700px)]:text-2xl">{name}</h1>
              <button
                type="button"
                className="-mr-3 -mt-1.5 flex size-11 shrink-0 items-center justify-center rounded-full text-brand-accent outline-none focus-visible:outline-3 focus-visible:outline-focus"
                aria-label="Voir la technique complète"
                onClick={() => setDetailOpen(true)}
              >
                <Info className="size-5" aria-hidden />
              </button>
            </div>
            {busy || !content?.coaching_cues?.execution ? null : (
              <p className={cn('mt-1.5 line-clamp-3 text-[15px] leading-snug text-text2', askEffort ? '[@media(max-height:700px)]:line-clamp-1' : '[@media(max-height:700px)]:line-clamp-2')}>
                {content.coaching_cues.execution}
              </p>
            )}
            {advice ? (
              <p className="mt-2 line-clamp-2 text-[15px] leading-snug [@media(max-height:700px)]:line-clamp-1">
                <span className="font-bold text-brand-accent">Consigne : </span>
                {advice}
              </p>
            ) : null}
            {busy ? (
              <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-4">
                <BigNumbers items={metrics} compact />
                <p className="text-[15px] font-semibold text-text2">Série {setIndex + 1} sur {exercise.sets.length}</p>
              </div>
            ) : (
              <section aria-label={`Série ${setIndex + 1} sur ${exercise.sets.length}`} className="mt-4 [@media(max-height:700px)]:mt-1">
                {set.setType === 'warmup' ? <p className="text-sm font-semibold text-text2">Échauffement</p> : null}
                <SetPills
                  sets={exercise.sets}
                  current={setIndex}
                  onUndo={(index) => {
                    setChosenIndex(exerciseIndex)
                    void uncompleteStep(exerciseIndex, index)
                  }}
                />
                <div className="mt-2 flex items-end justify-between gap-3">
                  <BigNumbers items={metrics} />
                  {previous ? (
                    <p className="shrink-0 text-right text-[13px] leading-tight text-text2">La dernière fois<br /><span className="text-[15px] font-semibold text-foreground">{readableSet(previous)}</span></p>
                  ) : null}
                </div>
                {target ? <p className="mt-2 text-sm font-semibold text-text2">{target}</p> : null}
              </section>
            )}
          </>
        )}
      </div>

      {timers}
      {busy ? null : (
        <Dock>
          {askEffort ? (
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-lg font-bold">Finie&nbsp;? C’était comment&nbsp;?</p>
                <button type="button" className="-mr-2 min-h-11 shrink-0 px-2 text-sm font-semibold text-brand-accent" onClick={() => validate()}>
                  Sans noter
                </button>
              </div>
              <EffortScale onPick={(rpe) => validate(rpe)} />
            </div>
          ) : (
            <Button type="button" variant="pill" className="w-full" onClick={() => (hold ? startHold(exerciseIndex, setIndex) : validate())}>
              {hold ? <Play className="size-5" aria-hidden /> : <Check className="size-5" strokeWidth={2.5} aria-hidden />}
              {hold ? 'Démarrer le chrono' : 'Valider la série'}
            </Button>
          )}
        </Dock>
      )}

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
