import { Link } from '@tanstack/react-router'

import { JsonLdScript } from '@/components/marketing/JsonLdScript'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Pill } from '@/design-system'
import type { CatalogSeoPageModel } from '@/lib/catalog/resolve-catalog-seo-page'
import { PageMeta } from '@/lib/seo/PageMeta'
import {
  breadcrumbJsonLd,
  catalogExercisePlanJsonLd,
  organizationJsonLd,
} from '@/lib/seo/json-ld'

type SessionTemplateIndexItem = Pick<
  CatalogSeoPageModel,
  'slug' | 'title' | 'metaDescription' | 'levelLabel' | 'durationMinutes' | 'goalLabel' | 'muscleSummary'
>

type SessionTemplatesIndexProps = {
  templates: SessionTemplateIndexItem[]
}

export function SessionTemplatesIndexMarketingView({ templates }: SessionTemplatesIndexProps) {
  const jsonLd = [
    organizationJsonLd(),
    breadcrumbJsonLd([
      { name: 'Accueil', path: '/' },
      { name: 'Modèles de séance', path: '/modeles-seance' },
    ]),
  ]

  return (
    <article className="space-y-8 py-10">
      <PageMeta
        title="Modèles de séance musculation"
        description="Découvrez des séances types RCoach : durée, niveau et groupes musculaires. Importez-les gratuitement dans l'application."
        path="/modeles-seance"
      />
      <JsonLdScript data={jsonLd} />

      <header className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-accent">
          Catalogue
        </p>
        <h1 className="m-0 text-[28px] font-bold leading-[1.15] tracking-[-0.01em]">
          Modèles de séance
        </h1>
        <p className="m-0 max-w-2xl text-base text-text2">
          Des séances structurées par l&apos;équipe RCoach. Consultez le détail puis importez le
          modèle dans votre app pour le personnaliser.
        </p>
      </header>

      <ul className="m-0 grid list-none gap-4 p-0 md:grid-cols-2">
        {templates.map((template) => (
          <li key={template.slug}>
            <Card className="flex h-full flex-col gap-3 p-5">
              <h2 className="text-base font-bold">
                <Link
                  to="/modeles-seance/$slug"
                  params={{ slug: template.slug }}
                  className="text-text no-underline hover:text-brand-accent"
                >
                  {template.title}
                </Link>
              </h2>
              <p className="text-sm text-text2">{template.metaDescription}</p>
              <p className="text-sm text-text3">
                {template.levelLabel}
                {template.durationMinutes ? ` · ${template.durationMinutes} min` : ''} ·{' '}
                {template.muscleSummary}
              </p>
              {template.goalLabel ? (
                <Pill tone="default" className="w-fit">
                  {template.goalLabel}
                </Pill>
              ) : null}
              <Button variant="soft" size="sm" className="mt-auto w-fit" asChild>
                <Link to="/modeles-seance/$slug" params={{ slug: template.slug }}>
                  Voir la fiche
                </Link>
              </Button>
            </Card>
          </li>
        ))}
      </ul>
    </article>
  )
}

type SessionTemplateDetailProps = {
  page: CatalogSeoPageModel
}

export function SessionTemplateDetailMarketingView({ page }: SessionTemplateDetailProps) {
  const registerRedirect = `/auth/register?returnTo=${encodeURIComponent('/app/sessions')}`
  const jsonLd = [
    organizationJsonLd(),
    breadcrumbJsonLd([
      { name: 'Accueil', path: '/' },
      { name: 'Modèles de séance', path: '/modeles-seance' },
      { name: page.title, path: `/modeles-seance/${page.slug}` },
    ]),
    catalogExercisePlanJsonLd({
      title: page.title,
      description: page.metaDescription,
      slug: page.slug,
      durationMinutes: page.durationMinutes,
      exercises: page.exercises.map((line) => line.name),
    }),
  ]

  return (
    <article className="space-y-8 py-10">
      <PageMeta
        title={page.title}
        description={page.metaDescription}
        path={`/modeles-seance/${page.slug}`}
      />
      <JsonLdScript data={jsonLd} />

      <header className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-accent">
          Modèle officiel
        </p>
        <h1 className="m-0 text-[28px] font-bold leading-[1.15] tracking-[-0.01em]">{page.title}</h1>
        <p className="m-0 max-w-2xl text-base text-text2">{page.metaDescription}</p>
        <p className="text-sm text-text3">
          {page.levelLabel}
          {page.durationMinutes ? ` · ${page.durationMinutes} min` : ''} · {page.muscleSummary}
        </p>
        {page.goalLabel ? (
          <Pill tone="default" className="w-fit">
            {page.goalLabel}
          </Pill>
        ) : null}
      </header>

      <Card className="space-y-4 p-5">
        <h2 className="text-base font-bold">Exercices</h2>
        <ol className="m-0 list-decimal space-y-2 pl-5 text-sm text-text2">
          {page.exercises.map((line) => (
            <li key={`${line.name}-${line.muscleGroupLabel}`}>
              <span className="font-semibold text-text">{line.name}</span>
              {line.muscleGroupLabel ? ` — ${line.muscleGroupLabel}` : null}
            </li>
          ))}
        </ol>
      </Card>

      <div className="flex flex-col gap-3 sm:flex-row">
        <Button variant="pill" className="sm:flex-1" asChild>
          <a href={registerRedirect}>Utiliser dans l&apos;app</a>
        </Button>
        <Button variant="soft" className="sm:flex-1" asChild>
          <Link to="/modeles-seance">Retour au catalogue</Link>
        </Button>
      </div>
    </article>
  )
}