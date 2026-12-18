/**
 * Balises minimales des pages de partage (/share/*) : titre et description
 * lisibles dans l'onglet et l'aperçu, toujours en `noindex` (page privée).
 */
export type ShareMeta = { title: string; description: string }

function exerciseCountLabel(count: number) {
  return `${count} exercice${count > 1 ? 's' : ''}`
}

export function sharedWorkoutMeta(
  workout: { title: string | null; exerciseCount: number; volumeLabel?: string | null } | null,
): ShareMeta {
  if (!workout) {
    return {
      title: 'Séance partagée',
      description: 'Une séance de musculation partagée depuis RCoach.',
    }
  }
  const title = workout.title?.trim()
  const details = [exerciseCountLabel(workout.exerciseCount), workout.volumeLabel ? `volume ${workout.volumeLabel}` : null]
    .filter(Boolean)
    .join(', ')
  return {
    title: title ? `${title} · séance partagée` : 'Séance partagée',
    description: `Séance partagée depuis RCoach : ${details}.`,
  }
}

export function sharedTemplateMeta(
  template: { name: string | null; exerciseCount: number } | null,
): ShareMeta {
  if (!template) {
    return {
      title: 'Modèle de séance partagé',
      description: 'Un modèle de séance de musculation partagé depuis RCoach.',
    }
  }
  const name = template.name?.trim()
  return {
    title: name ? `${name} · modèle partagé` : 'Modèle de séance partagé',
    description: `Modèle de séance partagé depuis RCoach : ${exerciseCountLabel(template.exerciseCount)}, à copier dans vos modèles.`,
  }
}
