import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'

import { ExerciseCatalogHub } from '@/components/marketing/ExerciseCatalogHub'
import { JsonLdScript } from '@/components/marketing/JsonLdScript'
import { MarketingHero } from '@/components/marketing/MarketingHero'
import { usePublicExerciseCatalogHub } from '@/hooks/usePublicExerciseCatalogHub'
import { PageMeta } from '@/lib/seo/PageMeta'
import { exerciseCatalogPath } from '@/lib/seo/exercise-slugs'
import { itemListJsonLd } from '@/lib/seo/json-ld'
import { muscleGroupSlug } from '@/lib/seo/muscle-group-slugs'
import {
  fetchPublicExerciseCatalog,
  publicExerciseDisplayName,
} from '@/lib/seo/public-exercise-catalog'

const PAGE = {
  path: '/exercices',
  title: 'Bibliothèque d’exercices de musculation',
  description:
    'Catalogue public d’exercices RCoach : fiches en français par groupe musculaire (pectoraux, dos, jambes…) avec consignes et démonstrations.',
  eyebrow: 'Catalogue',
  headline: 'Exercices de musculation',
  heroDescription:
    'Parcourez les mouvements publics du catalogue RCoach : nom en français, groupe musculaire, équipement et conseils d’exécution quand la fiche est prête.',
}

export const Route = createFileRoute('/_marketing/exercices/')({
  // Première page seulement : les suivantes se chargent à la demande (hub).
  loader: () => fetchPublicExerciseCatalog(),
  component: ExerciseCatalogIndexPage,
})

function ExerciseCatalogIndexPage() {
  const exercises = Route.useLoaderData()
  const [selectedGroupSlug, setSelectedGroupSlug] = useState<string | null>(null)
  const hub = usePublicExerciseCatalogHub(exercises, selectedGroupSlug)

  const listItems = exercises.slice(0, 40).map((exercise) => ({
    name: publicExerciseDisplayName(exercise),
    path: exerciseCatalogPath(
      {
        name: exercise.name,
        name_fr: exercise.nameFr,
        muscle_group: exercise.muscleGroup,
      },
      exercise.catalogSlug,
    ),
  }))

  return (
    <>
      <PageMeta
        title={PAGE.title}
        description={PAGE.description}
        path={PAGE.path}
        keywords="exercices musculation, développé couché, catalogue fitness, groupe musculaire"
      />
      <JsonLdScript
        data={itemListJsonLd({
          name: PAGE.title,
          description: PAGE.description,
          path: PAGE.path,
          items: listItems,
        })}
      />

      <MarketingHero
        eyebrow={PAGE.eyebrow}
        headline={PAGE.headline}
        description={PAGE.heroDescription}
        showMockups={false}
        secondaryCtaLabel=""
      />

      <section className="mx-auto max-w-6xl px-4 pb-16">
        <div className="mb-4 flex flex-wrap gap-2 text-sm">
          {Array.from(
            new Set(exercises.map((item) => muscleGroupSlug(item.muscleGroup))),
          ).map((slug) => (
            <Link
              key={slug}
              to="/exercices/$group"
              params={{ group: slug }}
              className="font-semibold text-brand-accent hover:underline"
            >
              Voir {slug}
            </Link>
          ))}
        </div>
        <ExerciseCatalogHub
          exercises={hub.exercises}
          selectedGroupSlug={selectedGroupSlug}
          onSelectGroupSlug={setSelectedGroupSlug}
          groupTotal={hub.groupTotal}
          hasMore={hub.hasMore}
          loadingMore={hub.loadingMore}
          onLoadMore={hub.loadMore}
        />
      </section>
    </>
  )
}