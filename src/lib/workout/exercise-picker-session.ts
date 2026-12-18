import type { Exercise } from '@/lib/graphql/operations'
import { normalizeInstanceEquipment } from '@/lib/workout/exercise-instance-key'
import { createLineKey } from '@/lib/workout/line-key'

export type ExercisePickerContext = 'active' | 'template' | 'program' | 'replace'

export type ExercisePickerReturnTo = {
  to: string
  params?: Record<string, string>
  search?: Record<string, unknown>
}

/** Ligne déjà présente dans la séance / le modèle (badge « déjà ajouté », jamais exclue). */
export type ExercisePickerPresentLine = {
  exerciseId: string
  equipment: string | null
}

/** Exercice choisi dans le picker ; `lineKey` pré-généré pour scroller vers la nouvelle ligne. */
export type PickedExercise = Exercise & { lineKey?: string }

export type ExercisePickerSession = {
  presentLines: ExercisePickerPresentLine[]
  mode: 'add' | 'replace'
  replaceIndex?: number
  context: ExercisePickerContext
  returnTo: ExercisePickerReturnTo
  programId?: string
  programDayId?: string
  templateId?: string
}

export type ExercisePickerResult = {
  exercise: PickedExercise
  mode: 'add' | 'replace'
  replaceIndex?: number
}

type ExercisePickerState = {
  session: ExercisePickerSession | null
  pendingAdds: PickedExercise[]
  completedResult: ExercisePickerResult | null
  scrollTargetLineKey: string | null
}

let state: ExercisePickerState = {
  session: null,
  pendingAdds: [],
  completedResult: null,
  scrollTargetLineKey: null,
}

export function getExercisePickerSession() {
  return state.session
}

export function openExercisePicker(session: ExercisePickerSession) {
  const mode = session.mode ?? 'add'

  state = {
    session: {
      ...session,
      mode,
      replaceIndex: mode === 'replace' ? session.replaceIndex : undefined,
    },
    pendingAdds: [],
    completedResult: null,
    scrollTargetLineKey: null,
  }
}

export function clearExercisePickerSession() {
  state = {
    session: null,
    pendingAdds: [],
    completedResult: null,
    scrollTargetLineKey: null,
  }
}

export function markExercisePickerScrollTarget(lineKey: string) {
  if (!state.session) {
    return
  }

  state = {
    ...state,
    scrollTargetLineKey: lineKey,
  }
}

/** Ajoute un exercice en attente (même mouvement plusieurs fois autorisé) ; renvoie sa `lineKey`. */
export function addPendingExercise(exercise: PickedExercise): string | null {
  if (!state.session) {
    return null
  }

  const picked = { ...exercise, lineKey: exercise.lineKey ?? createLineKey() }
  state = {
    ...state,
    session: {
      ...state.session,
      presentLines: [
        ...state.session.presentLines,
        { exerciseId: picked.id, equipment: picked.equipment ?? null },
      ],
    },
    pendingAdds: [...state.pendingAdds, picked],
  }
  return picked.lineKey
}

/** Mémorise une ligne ajoutée hors `pendingAdds` (séance active, programme). */
export function markExerciseAddedInPicker(exerciseId: string, equipment: string | null) {
  if (!state.session) {
    return
  }

  state = {
    ...state,
    session: {
      ...state.session,
      presentLines: [...state.session.presentLines, { exerciseId, equipment }],
    },
  }
}

/** Équipements déjà présents par mouvement (libellés du badge « déjà ajouté »). */
export function presentEquipmentByExercise(
  presentLines: readonly ExercisePickerPresentLine[],
): Map<string, string[]> {
  const byExercise = new Map<string, string[]>()
  for (const line of presentLines) {
    const equipment = normalizeInstanceEquipment(line.equipment)
    const current = byExercise.get(line.exerciseId) ?? []
    if (!current.includes(equipment)) {
      byExercise.set(line.exerciseId, [...current, equipment])
    }
  }
  return byExercise
}

export function completeExercisePicker(result: ExercisePickerResult) {
  state = {
    ...state,
    completedResult: result,
  }
}

export type ExercisePickerOutcome = {
  session: ExercisePickerSession
  pendingAdds: PickedExercise[]
  completedResult: ExercisePickerResult | null
}

export function consumeExercisePickerOutcome(): ExercisePickerOutcome | null {
  if (!state.session) {
    return null
  }

  const outcome: ExercisePickerOutcome = {
    session: state.session,
    pendingAdds: [...state.pendingAdds],
    completedResult: state.completedResult,
  }

  clearExercisePickerSession()
  return outcome
}

export function buildExercisePickerReturnNavigationState():
  | ExercisePickerNavigationState
  | undefined {
  if (!state.session || state.session.mode !== 'add') {
    return undefined
  }

  const scrollToLineKey =
    state.scrollTargetLineKey ??
    state.pendingAdds[state.pendingAdds.length - 1]?.lineKey

  if (state.session.context === 'template' && state.pendingAdds.length > 0) {
    return {
      exercisePickerAdds: [...state.pendingAdds],
      scrollToLineKey,
    }
  }

  if (
    (state.session.context === 'active' || state.session.context === 'replace') &&
    scrollToLineKey
  ) {
    return { scrollToLineKey }
  }

  return undefined
}

export type ExercisePickerNavigationState = {
  exercisePickerAdds?: PickedExercise[]
  scrollToLineKey?: string
}

export function peekExercisePickerPresentLines() {
  return state.session?.presentLines ?? []
}

export function peekExercisePickerPendingAdds() {
  return [...state.pendingAdds]
}

export function hasExercisePickerPendingWork() {
  return state.pendingAdds.length > 0 || state.completedResult != null
}

export function shouldKeepTemplateAddSessionForConsumer() {
  return (
    state.session?.context === 'template' &&
    state.session.mode === 'add' &&
    state.pendingAdds.length > 0
  )
}

export function shouldDeferTemplateSessionClear() {
  if (state.session?.context !== 'template') {
    return false
  }

  return state.pendingAdds.length > 0 || state.completedResult != null
}

export function peekExercisePickerScrollTarget() {
  return state.scrollTargetLineKey
}

function normalizePathname(pathname: string) {
  return pathname.replace(/\/$/, '') || '/'
}

export function resolveExercisePickerReturnPathname(returnTo: ExercisePickerReturnTo): string {
  let path = returnTo.to

  if (returnTo.params) {
    for (const [key, value] of Object.entries(returnTo.params)) {
      path = path.replace(`$${key}`, value)
    }
  }

  return normalizePathname(path)
}

export function isExercisePickerReturnLocation(
  pathname: string,
  returnTo: ExercisePickerReturnTo,
): boolean {
  return normalizePathname(pathname) === resolveExercisePickerReturnPathname(returnTo)
}

export function launchExercisePickerPage(options: {
  presentLines?: ExercisePickerPresentLine[]
  mode?: 'add' | 'replace'
  replaceIndex?: number
  context?: ExercisePickerContext
  returnTo: ExercisePickerReturnTo
  programId?: string
  programDayId?: string
  templateId?: string
  navigate: (options: {
    to: string
    search?: { context?: ExercisePickerContext }
    viewTransition?: boolean
  }) => void
}) {
  const context = options.context ?? 'active'

  openExercisePicker({
    presentLines: options.presentLines ?? [],
    mode: options.mode ?? 'add',
    replaceIndex: options.replaceIndex,
    context,
    returnTo: options.returnTo,
    programId: options.programId,
    programDayId: options.programDayId,
    templateId: options.templateId,
  })

  options.navigate({
    to: '/app/workout/add-exercise',
    search: { context },
    viewTransition: false,
  })
}
