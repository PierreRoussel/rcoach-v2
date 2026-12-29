import type { ActiveExerciseDraft, ActiveSetDraft } from '@/lib/db/dexie'
import type { useActiveWorkoutStore } from '@/lib/workout/active-store'

/**
 * Contrat entre la vue complète et la vue simplifiée de la séance.
 * Ajouter une action ou un champ sans dire ici ce qu'en fait la vue simplifiée
 * casse la compilation : voir `.cursor/rules/62-rcoach-workout-vues.mdc`.
 */
type SimpleViewHandling =
  /** Affiché ou utilisable dans la vue simplifiée. */
  | 'simple'
  /** Géré par le store, l'écran commun ou le menu : rien à faire dans les vues. */
  | 'commun'
  /** Réservé à la vue complète, avec la raison. */
  | `complete: ${string}`

type StoreState = ReturnType<typeof useActiveWorkoutStore.getState>
type StoreAction = {
  [K in keyof StoreState]: StoreState[K] extends (...args: never[]) => unknown ? K : never
}[keyof StoreState]

const EDIT = 'complete: modifie la séance' as const

export const ACTION_PARITY: Record<StoreAction, SimpleViewHandling> = {
  completeStep: 'simple',
  uncompleteStep: 'simple',
  startHold: 'simple',
  logEmomMinute: 'simple',
  updatePlannedSet: 'simple',
  hydrate: 'commun',
  applyExerciseRemap: 'commun',
  startWorkout: 'commun',
  startWorkoutFromTemplate: 'commun',
  startWorkoutFromPrescription: 'commun',
  applySessionLevel: 'commun',
  setExerciseDeviationReason: 'commun',
  startRest: 'commun',
  adjustRest: 'commun',
  tickRest: 'commun',
  skipRest: 'commun',
  stopHold: 'commun',
  tickHold: 'commun',
  tickEmom: 'commun',
  finishWorkout: 'commun',
  cancelWorkout: 'commun',
  completeCurrentStep: 'commun',
  getCircuitSteps: 'commun',
  getCurrentStep: 'commun',
  getNextStepLabel: 'commun',
  skipEmomMinute: 'complete: la minute passe seule à la fin du chrono',
  goToStep: 'complete: la vue simplifiée choisit l’exercice depuis sa liste',
  addExercise: EDIT,
  removeExercise: EDIT,
  replaceExercise: EDIT,
  setExerciseEquipment: EDIT,
  setExerciseTrackingMode: EDIT,
  reorderExercises: EDIT,
  updateExerciseDefaultRest: EDIT,
  applySupersetMembership: EDIT,
  removeFromSuperset: EDIT,
  applyEmomGroupMembership: EDIT,
  removeFromEmomGroup: EDIT,
  updateExerciseTargetReps: EDIT,
  updateExerciseTargetWeight: EDIT,
  addPlannedSet: EDIT,
  generateWarmupForExercise: EDIT,
  removePlannedSet: EDIT,
  reorderPlannedSets: EDIT,
}

export const SET_FIELD_PARITY: Record<keyof ActiveSetDraft, SimpleViewHandling> = {
  setIndex: 'simple',
  setType: 'simple',
  weightKg: 'simple',
  reps: 'simple',
  durationSeconds: 'simple',
  rpe: 'simple',
  repsMax: 'simple',
  tempo: 'simple',
  isAmrap: 'simple',
  distanceM: 'simple',
  completedAt: 'simple',
  restSeconds: 'commun',
  plannedIndex: 'commun',
  adjustedLevel: 'commun',
  distanceKm: 'complete: aucune saisie dans les vues de séance',
  targetRpe: 'complete: cible chiffrée, à montrer en clair au lot 2',
  targetPercent1rm: 'complete: déjà converti en kilos',
}

export const EXERCISE_FIELD_PARITY: Record<keyof ActiveExerciseDraft, SimpleViewHandling> = {
  exerciseId: 'simple',
  exerciseName: 'simple',
  exerciseNameFr: 'simple',
  muscleGroup: 'simple',
  secondaryMuscleGroups: 'simple',
  equipment: 'simple',
  trackingMode: 'simple',
  supersetId: 'simple',
  emomGroupId: 'simple',
  targetReps: 'simple',
  targetWeightKg: 'simple',
  notes: 'simple',
  coachOverlay: 'simple',
  sets: 'simple',
  lineKey: 'commun',
  defaultRestSeconds: 'commun',
  plannedSets: 'commun',
  plannedTarget: 'commun',
  prescribedExerciseId: 'complete: détail d’un écart à la séance du coach',
  deviationReason: 'complete: détail d’un écart à la séance du coach',
  prescribedSummary: 'complete: les chiffres prévus sont déjà ceux affichés',
}
