import { createFileRoute, Link, notFound } from '@tanstack/react-router'

import { JsonLdScript } from '@/components/marketing/JsonLdScript'
import { PublicExerciseDemo } from '@/components/marketing/PublicExerciseDemo'
import { PageMeta } from '@/lib/seo/PageMeta'
import {
  breadcrumbJsonLd,
  exercisePlanJsonLd,
  howToJsonLd,
} from '@/lib/seo/json-ld'
import {
  muscleGroupFromSlug,
  muscleGroupLabelFromSlug,
} from '@/lib/seo/muscle-group-slugs'
import {
  publicExerciseDisplayName,
  resolvePublicExerciseDetail,
} from '@/lib/seo/public-exercise-catalog'
import { getPublicExerciseDemoFileUrl } from '@/lib/storage/exercise-demo'
import { MUSCLE_GROUP_LABELS } from '@/lib/stats/muscle-groups'
import { formatEquipmentLabel } from '@/lib/workout/exercise-labels'
import {
  parseExerciseCoachingCues,
  hasCoachingContent,
} from '@/lib/workout/exercise-coaching'
import { Pill } from '@/design-system'
import { SITE_DEFAULT_OG_IMAGE } from '@/lib/seo/site'

export const Route = createFileRoute('/_marketing/exercices/$group/$slug')({
  loader: ({ params }) => resolvePublicExerciseDetail(params.group, params.slug),
  component: ExerciseDetailPage,
})

function ExerciseDetailPage() {
  const exercise = Route.useLoaderData()
  const { group, slug } = Route.useParams()

  if (!exercise || muscleGroupFromSlug(group) !== exercise.muscleGroup) {
    throw notFound()
  }

  const titleFr = publicExerciseDisplayName(exercise)
  const groupLabel =
    muscleGroupLabelFromSlug(group) ?? MUSCLE_GROUP_LABELS[exercise.muscleGroup]
  // Slug actuel (une ancienne URL résolue pointe sa canonique vers la nouvelle).
  const path = `/exercices/${group}/${exercise.catalogSlug ?? slug}`
  const equipmentLabel = formatEquipmentLabel(exercise.equipment)
  const description =
    exercise.descriptionFr?.trim() ||
    `Fiche exercice ${titleFr} (${groupLabel.toLowerCase()}) — équipement : ${equipmentLabel}.`
  const coaching = parseExerciseCoachingCues(exercise.coachingCues)
  const posterUrl =
    getPublicExerciseDemoFileUrl(exercise.demoPosterFileId) ?? SITE_DEFAULT_OG_IMAGE

  const howToSteps = buildHowToSteps(coaching)

  return (
    <>
      <PageMeta
        title={titleFr}
        description={description}
        path={path}
        ogImage={posterUrl.startsWith('http') ? posterUrl : undefined}
      />
      <JsonLdScript
        data={breadcrumbJsonLd([
          { name: 'Exercices', path: '/exercices' },
          { name: groupLabel, path: `/exercices/${group}` },
          { name: titleFr, path },
        ])}
      />
      <JsonLdScript
        data={exercisePlanJsonLd({
          name: titleFr,
          description,
          path,
          muscle: groupLabel,
          equipment: equipmentLabel ?? undefined,
          image: posterUrl.startsWith('http') ? posterUrl : undefined,
        })}
      />
      {howToSteps ? (
        <JsonLdScript
          data={howToJsonLd({
            id: slug,
            name: titleFr,
            description,
            steps: howToSteps,
          })}
        />
      ) : null}

      <article
        className="mx-auto max-w-3xl space-y-6 px-4 py-12"
        data-testid="exercise-catalog-detail"
      >
        <Link
          to="/exercices/$group"
          params={{ group }}
          className="text-sm font-semibold text-brand-accent"
        >
          ← {groupLabel}
        </Link>

        <header className="space-y-3">
          <p className="text-xs font-semibold tracking-[0.12em] text-brand-accent uppercase">
            Exercice
          </p>
          <h1 className="text-[28px] font-bold text-text">{titleFr}</h1>
          <div className="flex flex-wrap gap-2">
            <Pill tone="accent">{groupLabel}</Pill>
            <Pill tone="default">{equipmentLabel}</Pill>
          </div>
        </header>

        <PublicExerciseDemo
          name={titleFr}
          muscleGroup={exercise.muscleGroup}
          contentStatus={exercise.contentStatus}
          demoFileId={exercise.demoFileId}
          demoPosterFileId={exercise.demoPosterFileId}
        />

        {exercise.descriptionFr ? (
          <section className="rounded-[20px] bg-surface p-5">
            <h2 className="text-base font-bold">Description</h2>
            <p className="mt-2 text-sm leading-relaxed text-text2">
              {exercise.descriptionFr}
            </p>
          </section>
        ) : null}

        {hasCoachingContent(coaching, null) ? (
          <section className="rounded-[20px] bg-surface p-5">
            <h2 className="text-base font-bold">Conseils d’exécution</h2>
            {coaching?.summary ? (
              <p className="mt-2 text-sm text-text2">{coaching.summary}</p>
            ) : null}
            <CoachingBlock label="Mise en place" text={coaching?.setup} />
            <CoachingBlock label="Exécution" text={coaching?.execution} />
            <BulletBlock title="Repères" items={coaching?.cues} />
            <BulletBlock title="Erreurs fréquentes" items={coaching?.mistakes} />
          </section>
        ) : null}
      </article>
    </>
  )
}

function CoachingBlock({ label, text }: { label: string; text?: string }) {
  if (!text?.trim()) {
    return null
  }

  return (
    <div>
      <h3 className="mt-4 text-sm font-bold text-text">{label}</h3>
      <p className="mt-1 text-sm text-text2">{text}</p>
    </div>
  )
}

function BulletBlock({ title, items }: { title: string; items?: string[] }) {
  if (!items?.length) {
    return null
  }

  return (
    <div className="mt-4">
      <h3 className="text-sm font-bold text-text">{title}</h3>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-text2">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  )
}

function buildHowToSteps(
  coaching: ReturnType<typeof parseExerciseCoachingCues>,
): Array<{ name: string; text: string }> | null {
  if (!coaching) {
    return null
  }

  const steps: Array<{ name: string; text: string }> = []
  if (coaching.setup) {
    steps.push({ name: 'Mise en place', text: coaching.setup })
  }
  if (coaching.execution) {
    steps.push({ name: 'Exécution', text: coaching.execution })
  }
  for (const cue of coaching.cues ?? []) {
    steps.push({ name: 'Repère', text: cue })
  }

  return steps.length >= 2 ? steps : null
}