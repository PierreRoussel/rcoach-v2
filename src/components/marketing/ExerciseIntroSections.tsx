import { Link } from '@tanstack/react-router'

import type { ExerciseIntro } from '@/content/marketing/exercise-intros'
import { cn } from '@/lib/utils'

type ExerciseIntroSectionsProps = {
  intro: ExerciseIntro
  className?: string
}

/**
 * Sections H2 de l'introduction d'un hub exercices, suivies du renvoi vers les
 * modèles de séance et le générateur (le `lead` est rendu sous le H1 par la page).
 */
export function ExerciseIntroSections({ intro, className }: ExerciseIntroSectionsProps) {
  return (
    <div className={cn('max-w-3xl space-y-8', className)} data-testid="exercise-intro">
      {intro.sections.map((section) => (
        <section key={section.title}>
          <h2 className="text-xl font-bold text-foreground">{section.title}</h2>
          {section.paragraphs.map((paragraph) => (
            <p key={paragraph.slice(0, 32)} className="mt-3 text-base leading-relaxed text-text2">
              {paragraph}
            </p>
          ))}
        </section>
      ))}
      <p className="text-base leading-relaxed text-text2">
        Pour démarrer sans construire votre programme, partez d’un{' '}
        <Link to="/modeles-seance" className="font-semibold text-brand-accent underline-offset-2 hover:underline">
          modèle de séance
        </Link>{' '}
        ou du{' '}
        <Link
          to="/generateur-entrainement"
          className="font-semibold text-brand-accent underline-offset-2 hover:underline"
        >
          générateur d’entraînement
        </Link>
        , importables gratuitement dans RCoach.
      </p>
    </div>
  )
}
