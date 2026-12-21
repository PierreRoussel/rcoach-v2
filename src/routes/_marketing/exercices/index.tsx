import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'

import { ExerciseCatalogHub } from '@/components/marketing/ExerciseCatalogHub'
import { ExerciseIntroSections } from '@/components/marketing/ExerciseIntroSections'
import { JsonLdScript } from '@/components/marketing/JsonLdScript'
import { MarketingHero } from '@/components/marketing/MarketingHero'
import { EXERCISE_HUB_INTRO } from '@/content/marketing/exercise-intros'
import { usePublicExerciseCatalogHub } from '@/hooks/usePublicExerciseCatalogHub'
import { PageMeta } from '@/lib/seo/PageMeta'
import { exerciseCatalogPath } from '@/lib/seo/exercise-slugs'
import { itemListJsonLd } from '@/lib/seo/json-ld'
import { listCatalogGroupSlugs, muscleGroupLabelFromSlug } from '@/lib/seo/muscle-group-slugs'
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
        description={EXERCISE_HUB_INTRO.lead}
        showMockups={false}
        secondaryCtaLabel=""
      />

      <section className="mx-auto max-w-6xl px-4 pb-12" aria-labelledby="exercise-catalog-title">
        <h2 id="exercise-catalog-title" className="text-[28px] font-bold text-foreground">
          Les fiches par groupe musculaire
        </h2>
        <ul className="mb-6 mt-4 flex flex-wrap gap-x-4 gap-y-2 text-base">
          {listCatalogGroupSlugs().map((slug) => (
            <li key={slug}>
              <Link
                to="/exercices/$group"
                params={{ group: slug }}
                className="font-semibold text-brand-accent hover:underline"
              >
                {muscleGroupLabelFromSlug(slug)}
              </Link>
            </li>
          ))}
        </ul>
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

      <section className="mx-auto max-w-6xl px-4 pb-16">
        <ExerciseIntroSections intro={EXERCISE_HUB_INTRO} />
      </section>
    </>
  )
}