import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'

import { HelpBreadcrumb, HelpContactCard, HelpShell } from '@/components/help/HelpShell'
import { JsonLdScript } from '@/components/marketing/JsonLdScript'
import { getHelpArticles } from '@/lib/help/help'
import { HELP_AUDIENCES, helpCrumbs, type HelpAudience } from '@/lib/help/help-meta'
import { groupHelpArticlesBySection } from '@/lib/help/help-sections'
import { PageMeta } from '@/lib/seo/PageMeta'
import { breadcrumbJsonLd } from '@/lib/seo/json-ld'
import { absoluteUrl } from '@/lib/seo/site'

type HelpAudienceIndexProps = {
  audience: HelpAudience
  title: string
  description: string
  intro: string
  contactSubject: string
}

/** Sommaire d'un centre d'aide (`/help/coach`, `/help/athlete`) groupé par rubrique. */
export function HelpAudienceIndex({
  audience,
  title,
  description,
  intro,
  contactSubject,
}: HelpAudienceIndexProps) {
  const articles = getHelpArticles(audience)
  const groups = groupHelpArticlesBySection(articles)
  const crumbs = helpCrumbs(audience)

  return (
    <HelpShell>
      <PageMeta title={title} description={description} path={HELP_AUDIENCES[audience].path} />
      <JsonLdScript
        data={[
          breadcrumbJsonLd([{ name: 'Accueil', path: '/' }, ...crumbs]),
          {
            '@context': 'https://schema.org',
            '@type': 'ItemList',
            name: title,
            itemListElement: articles.map((article, index) => ({
              '@type': 'ListItem',
              position: index + 1,
              name: article.title,
              url: absoluteUrl(article.path),
            })),
          },
        ]}
      />

      <HelpBreadcrumb items={crumbs} />

      <header className="mt-6" data-testid={`help-${audience}-index`}>
        <p className="text-xs font-semibold tracking-[0.12em] text-brand-accent uppercase">
          Centre d’aide
        </p>
        <h1 className="mt-2 text-[28px] leading-tight font-bold">{title}</h1>
        <p className="mt-3 text-base text-text2">{intro}</p>
      </header>

      <div className="mt-8 space-y-8">
        {groups.map((group) => (
          <section key={group.section} aria-labelledby={`help-section-${group.section}`}>
            <h2 id={`help-section-${group.section}`} className="text-base font-bold">
              {group.label}
            </h2>
            <ul className="mt-3 grid gap-2">
              {group.articles.map((article) => (
                <li key={article.slug}>
                  <Link
                    to={article.path}
                    className="flex items-center gap-3 rounded-[20px] bg-surface px-5 py-4 transition-colors hover:bg-surface2 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-base font-semibold">{article.title}</span>
                      <span className="mt-0.5 block text-sm text-text2">{article.description}</span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-text3" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <div className="mt-10">
        <HelpContactCard subject={contactSubject} />
      </div>
    </HelpShell>
  )
}
