import {
  countCompletedSets,
  countPlannedSets,
  type CircuitExercise,
} from '@/lib/workout/workout-circuit'

/**
 * Annonce affichée quand une séance en cours est restaurée après fermeture de l'app :
 * l'athlète sait que rien n'est perdu et où il en est.
 */
export function describeResumedWorkout(exercises: CircuitExercise[]): {
  title: string
  description: string
} {
  const completed = countCompletedSets(exercises)
  const planned = countPlannedSets(exercises)
  const description =
    completed === 0
      ? 'Rien n’est perdu : reprenez où vous en étiez.'
      : `${completed} série${completed > 1 ? 's' : ''} validée${completed > 1 ? 's' : ''} sur ${planned}, rien n’est perdu.`
  return { title: 'Séance reprise', description }
}
