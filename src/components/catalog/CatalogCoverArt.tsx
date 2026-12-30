import { Bike, Dumbbell, Flame, HeartPulse, PersonStanding, Timer, type LucideIcon } from 'lucide-react'
import { createElement } from 'react'

import type { CatalogCoverExercise } from '@/lib/catalog/session-templates'
import { cn } from '@/lib/utils'
import { getExerciseIllustration } from '@/lib/workout/exercise-illustrations'

import './CatalogCoverArt.css'

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  hiit: Flame,
  hybride: Timer,
  mobilite: PersonStanding,
  cardio: HeartPulse,
}

function fallbackIcon(exercises: CatalogCoverExercise[], categorySlug: string | null | undefined) {
  if (exercises.some((exercise) => /\b(bike|cycling)\b/i.test(exercise.name))) return Bike
  return CATEGORY_ICONS[categorySlug ?? ''] ?? Dumbbell
}

export type CatalogCoverArtProps = {
  /** Exercices de la séance : le premier qui a une figure illustre la carte. */
  exercises: CatalogCoverExercise[]
  categorySlug?: string | null
  className?: string
}

/** Figure de l'exercice phare (ou icône de catégorie) posée sur le dégradé, sans image envoyée. */
export default function CatalogCoverArt({ exercises, categorySlug, className }: CatalogCoverArtProps) {
  for (const exercise of exercises) {
    // Presque toutes les séances s'ouvrent sur l'échauffement : il ne les distingue pas.
    if (/^warm ?up$/i.test(exercise.name.trim())) continue
    // La position finale (bas du squat, barre poussée…) est la plus reconnaissable.
    const step = getExerciseIllustration(exercise.name, exercise.equipment)?.steps.at(-1)
    if (step) {
      return (
        <div
          aria-hidden
          data-testid="catalog-cover-figure"
          className={cn('catalog-cover-art', className)}
          // SVG généré par le modèle articulé, jamais d'entrée utilisateur.
          dangerouslySetInnerHTML={{ __html: step.svg }}
        />
      )
    }
  }

  return (
    <div aria-hidden className={cn('catalog-cover-art', className)}>
      {createElement(fallbackIcon(exercises, categorySlug), { className: 'text-white/30', strokeWidth: 1.5 })}
    </div>
  )
}
