import { createFileRoute, Link, notFound } from '@tanstack/react-router'

import { JsonLdScript } from '@/components/marketing/JsonLdScript'
import { PageMeta } from '@/lib/seo/PageMeta'
import { exerciseCatalogPath, exerciseSlugFr } from '@/lib/seo/exercise-slugs'
import { breadcrumbJsonLd, itemListJsonLd } from '@/lib/seo/json-ld'
import {
  muscleGroupFromSlug,
  muscleGroupLabelFromSlug,
  muscleGroupSlug,
} from '@/lib/seo/muscle-group-slugs'
import {
  fetchPublicExerciseCatalogForGroupSlug,
  publicExerciseDisplayName,
} from '@/lib/seo/public-exercise-catalog'
import { MUSCLE_GROUP_LABELS } from '@/lib/stats/muscle-groups'
import { Pill } from '@/design-system'

export const Route = createFileRoute('/_marketing/exercices/$group/')({
  loader: ({ params }) =>
    fetchPublicExerciseCatalogForGroupSlug(params.group).then((exercises) => ({
      exercises,
      groupSlug: params.group,
    })),
  component: ExerciseGroupPage,
})

function ExerciseGroupPage() {
  const { exercises, groupSlug } = Route.useLoaderData()
  const muscleGroup = muscleGroupFromSlug(groupSlug)
  if (!muscleGroup) {
    throw notFound()
  }

  const label = muscleGroupLabelFromSlug(groupSlug) ?? groupSlug
  const path = `/exercices/${groupSlug}`
  const description = `Exercices de musculation pour ${label.toLowerCase()} : fiches RCoach en français (catalogue public).`

  const listItems = exercises.map((exercise) => ({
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
      <PageMeta title={`Exercices ${label}`} description={description} path={path} />
      <JsonLdScript
        data={breadcrumbJsonLd([
          { name: 'Exercices', path: '/exercices' },
          { name: label, path },
        ])}
      />
      <JsonLdScript
        data={itemListJsonLd({
          name: `Exercices — ${label}`,
          description,
          path,
          items: listItems,
        })}
      />

      <section className="mx-auto max-w-6xl space-y-6 px-4 py-12">
        <div>
          <p className="text-xs font-semibold tracking-[0.12em] text-brand-accent uppercase">
            Groupe musculaire
          </p>
          <h1 className="mt-2 text-[28px] font-bold text-text">Exercices — {label}</h1>
          <p className="mt-2 max-w-2xl text-sm text-text2">{description}</p>
          <Link to="/exercices" className="mt-4 inline-block text-sm font-semibold text-brand-accent">
            Retour au catalogue
          </Link>
        </div>

        <ul className="grid gap-3 sm:grid-cols-2" data-testid="exercise-group-list">
          {exercises.length === 0 ? (
            <li className="rounded-[20px] bg-surface p-5 text-sm text-text2">
              Aucune fiche publique pour ce groupe pour le moment.
            </li>
          ) : (
            exercises.map((exercise) => (
              <li key={exercise.id}>
                <Link
                  to="/exercices/$group/$slug"
                  params={{
                    group: groupSlug,
                    slug: exercise.catalogSlug ?? exerciseSlugFr(exercise),
                  }}
                  className="block rounded-[20px] bg-surface p-4 hover:bg-surface2"
                >
                  <p className="text-base font-bold">{publicExerciseDisplayName(exercise)}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Pill tone="default">{MUSCLE_GROUP_LABELS[exercise.muscleGroup]}</Pill>
                    <span className="text-xs text-text3">{exercise.contentStatus}</span>
                  </div>
                </Link>
              </li>
            ))
          )}
        </ul>
      </section>
    </>
  )
}