import { createFileRoute, Link, notFound } from '@tanstack/react-router'

import { ExerciseIntroSections } from '@/components/marketing/ExerciseIntroSections'
import { JsonLdScript } from '@/components/marketing/JsonLdScript'
import { EXERCISE_GROUP_INTROS } from '@/content/marketing/exercise-intros'
import { PageMeta } from '@/lib/seo/PageMeta'
import { exerciseCatalogPath, exerciseSlugFr } from '@/lib/seo/exercise-slugs'
import { breadcrumbJsonLd, itemListJsonLd } from '@/lib/seo/json-ld'
import {
  muscleGroupFromSlug,
  muscleGroupLabelFromSlug,
} from '@/lib/seo/muscle-group-slugs'
import {
  fetchPublicExerciseCatalogForGroupSlug,
  publicExerciseDisplayName,
} from '@/lib/seo/public-exercise-catalog'
import { buildExerciseGroupSeoMeta } from '@/lib/seo/exercise-seo'
import { formatEquipmentLabel } from '@/lib/workout/exercise-labels'
import { Pill } from '@/design-system'

export const Route = createFileRoute('/_marketing/exercices/$group/')({
  loader: async ({ params }) => {
    // Groupe inconnu : page 404 (levé au rendu, notFound() tombait dans le gestionnaire d'erreur).
    if (!muscleGroupFromSlug(params.group)) {
      throw notFound()
    }
    const exercises = await fetchPublicExerciseCatalogForGroupSlug(params.group)
    return { exercises, groupSlug: params.group }
  },
  component: ExerciseGroupPage,
})

function ExerciseGroupPage() {
  const { exercises, groupSlug } = Route.useLoaderData()
  const muscleGroup = muscleGroupFromSlug(groupSlug)
  if (!muscleGroup) {
    throw notFound()
  }

  const label = muscleGroupLabelFromSlug(groupSlug) ?? groupSlug
  const intro = EXERCISE_GROUP_INTROS[muscleGroup]
  const path = `/exercices/${groupSlug}`
  const { title, description } = buildExerciseGroupSeoMeta({
    muscleGroup,
    label,
    exercises,
    equipmentLabel: formatEquipmentLabel,
  })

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
      <PageMeta title={title} description={description} path={path} />
      <JsonLdScript
        data={breadcrumbJsonLd([
          { name: 'Accueil', path: '/' },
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
          <p className="mt-3 max-w-3xl text-base leading-relaxed text-text2">{intro.lead}</p>
          <Link to="/exercices" className="mt-4 inline-block text-base font-semibold text-brand-accent">
            Retour au catalogue
          </Link>
        </div>

        <h2 className="pt-2 text-xl font-bold text-foreground">
          Fiches d’exercices — {label}
          <span className="ml-2 text-base font-semibold tabular-nums text-text3">{exercises.length}</span>
        </h2>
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
                    <Pill tone="default">{formatEquipmentLabel(exercise.equipment)}</Pill>
                  </div>
                </Link>
              </li>
            ))
          )}
        </ul>

        <ExerciseIntroSections intro={intro} className="pt-6" />
      </section>
    </>
  )
}