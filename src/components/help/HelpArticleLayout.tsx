import { Link } from '@tanstack/react-router'
import { ArrowLeft, ArrowRight, ExternalLink } from 'lucide-react'

import { HelpBreadcrumb, HelpContactCard, HelpShell } from '@/components/help/HelpShell'
import { BlogTableOfContents } from '@/components/marketing/BlogTableOfContents'
import { JsonLdScript } from '@/components/marketing/JsonLdScript'
import { Pill } from '@/design-system'
import {
  getAdjacentHelpArticles,
  getRelatedHelpArticles,
  type HelpArticle,
} from '@/lib/help/help'
import { COACH_HELP_CRUMBS, HELP_SECTION_LABELS } from '@/lib/help/help-meta'
import { PageMeta } from '@/lib/seo/PageMeta'
import { formatBlogDate, formatBlogReadingTime } from '@/lib/seo/blog'
import { breadcrumbJsonLd, faqPageJsonLd, howToJsonLd } from '@/lib/seo/json-ld'

export function HelpArticleLayout({ article }: { article: HelpArticle }) {
  const { Content } = article
  const crumbs = [...COACH_HELP_CRUMBS, { name: article.title, path: article.path }]
  const related = getRelatedHelpArticles(article)
  const { previous, next } = getAdjacentHelpArticles(article)

  return (
    <HelpShell>
      <PageMeta title={article.title} description={article.description} path={article.path} />
      <JsonLdScript
        data={[
          breadcrumbJsonLd([{ name: 'Accueil', path: '/' }, ...crumbs]),
          ...(article.howTo
            ? [
                howToJsonLd({
                  id: article.slug,
                  name: article.howTo.name,
                  description: article.description,
                  steps: article.howTo.steps,
                }),
              ]
            : []),
          ...(article.faq.length > 0 ? [faqPageJsonLd(article.faq)] : []),
        ]}
      />

      <HelpBreadcrumb items={crumbs} />

      <article className="mt-6" data-testid="help-article">
        <header>
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone="secondary">{HELP_SECTION_LABELS[article.section]}</Pill>
            <span className="text-sm text-text2">
              Mis à jour le{' '}
              <time dateTime={article.updatedAt}>{formatBlogDate(article.updatedAt)}</time> ·{' '}
              {formatBlogReadingTime(article.readingMinutes)}
            </span>
          </div>
          <h1 className="mt-4 text-[28px] leading-tight font-bold">{article.title}</h1>
          <p className="mt-3 text-base text-text2">{article.description}</p>
        </header>

        {article.screens.length > 0 ? (
          <div className="mt-6 flex flex-wrap gap-2" aria-label="Écrans concernés">
            {article.screens.map((screen) => (
              <a
                key={screen.path}
                href={screen.path}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-surface2 px-4 text-sm font-semibold text-foreground transition-colors hover:bg-surface focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus"
              >
                Ouvrir : {screen.label}
                <ExternalLink className="size-3.5 text-text3" aria-hidden />
              </a>
            ))}
          </div>
        ) : null}

        <div className="mt-8">
          <BlogTableOfContents headings={article.headings} />
        </div>

        <div className="prose prose-neutral mt-8 max-w-none dark:prose-invert prose-headings:font-bold prose-a:text-primary">
          <Content />
        </div>

        {article.faq.length > 0 ? (
          <section className="mt-10" aria-labelledby="help-faq-title">
            <h2 id="help-faq-title" className="text-xl font-bold">
              Questions fréquentes
            </h2>
            <div className="mt-4 space-y-3">
              {article.faq.map((item) => (
                <details key={item.question} className="group rounded-[20px] bg-surface px-5 py-4">
                  <summary className="cursor-pointer list-none text-base font-semibold marker:hidden">
                    {item.question}
                  </summary>
                  <p className="mt-2 text-sm text-text2">{item.answer}</p>
                </details>
              ))}
            </div>
          </section>
        ) : null}
      </article>

      {related.length > 0 ? (
        <section className="mt-10" aria-labelledby="help-related-title">
          <h2 id="help-related-title" className="text-base font-bold">
            À lire aussi
          </h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {related.map((item) => (
              <li key={item.slug}>
                <Link
                  to="/help/coach/$slug"
                  params={{ slug: item.slug }}
                  className="block h-full rounded-[20px] bg-surface px-5 py-4 text-sm font-semibold transition-colors hover:bg-surface2"
                >
                  {item.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <nav className="mt-10 grid gap-2 sm:grid-cols-2" aria-label="Pages précédente et suivante">
        {previous ? (
          <Link
            to="/help/coach/$slug"
            params={{ slug: previous.slug }}
            className="flex items-center gap-2 rounded-[20px] bg-surface2 px-5 py-4 text-sm font-semibold"
          >
            <ArrowLeft className="size-4 shrink-0" aria-hidden />
            <span>{previous.title}</span>
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link
            to="/help/coach/$slug"
            params={{ slug: next.slug }}
            className="flex items-center justify-end gap-2 rounded-[20px] bg-surface2 px-5 py-4 text-right text-sm font-semibold"
          >
            <span>{next.title}</span>
            <ArrowRight className="size-4 shrink-0" aria-hidden />
          </Link>
        ) : null}
      </nav>

      <div className="mt-10">
        <HelpContactCard subject={`Aide coach : ${article.title}`} />
      </div>
    </HelpShell>
  )
}
