import { createFileRoute, Link } from '@tanstack/react-router'

import { AppReturnNav } from '@/components/legal/AppReturnNav'
import { JsonLdScript } from '@/components/marketing/JsonLdScript'
import { MarketingCta } from '@/components/marketing/MarketingCta'
import {
  ABOUT_FACTS,
  ABOUT_META,
  ABOUT_SECTIONS,
  ABOUT_SUMMARY,
} from '@/content/marketing/about'
import {
  APP_VERSION,
  LEGAL_PATHS,
  LEGAL_PUBLISHER_ADDRESS,
  LEGAL_PUBLISHER_NAME,
  SUPPORT_EMAIL,
  supportMailto,
} from '@/lib/legal/config'
import { PageMeta } from '@/lib/seo/PageMeta'
import { aboutPageJsonLd, breadcrumbJsonLd } from '@/lib/seo/json-ld'

/** Même URL `/about`, désormais dans le shell marketing (navigation + pied de page). */
export const Route = createFileRoute('/_marketing/about')({
  component: AboutPage,
})

function AboutPage() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-10" data-testid="about-page">
      <PageMeta title={ABOUT_META.title} description={ABOUT_META.description} path="/about" />
      <JsonLdScript
        data={[
          aboutPageJsonLd({ description: ABOUT_META.description }),
          breadcrumbJsonLd([
            { name: 'Accueil', path: '/' },
            { name: 'À propos', path: '/about' },
          ]),
        ]}
      />
      <AppReturnNav className="mb-4" />

      <header className="space-y-3">
        <p className="text-xs font-semibold tracking-[0.12em] text-brand-accent uppercase">
          À propos
        </p>
        <h1 className="font-display text-3xl font-black leading-tight md:text-4xl">
          RCoach, l’app française de musculation et de nutrition
        </h1>
        <p className="text-lg text-muted-foreground">{ABOUT_SUMMARY}</p>
      </header>

      <section aria-labelledby="about-facts" className="mt-8 rounded-2xl bg-surface p-5">
        <h2 id="about-facts" className="font-display text-lg font-black">
          L’essentiel
        </h2>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          {ABOUT_FACTS.map((fact) => (
            <div key={fact.label}>
              <dt className="text-text3">{fact.label}</dt>
              <dd className="font-semibold text-text">{fact.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {ABOUT_SECTIONS.map((section) => (
        <section key={section.id} id={section.id} className="mt-10 space-y-3">
          <h2 className="font-display text-2xl font-black">{section.title}</h2>
          {section.paragraphs.map((paragraph) => (
            <p key={paragraph} className="text-muted-foreground">
              {paragraph}
            </p>
          ))}
        </section>
      ))}

      <nav aria-label="Découvrir RCoach" className="mt-8 flex flex-wrap gap-x-4 gap-y-2 text-sm font-semibold">
        <Link to="/fonctionnalites" className="text-brand-accent hover:underline">
          Fonctionnalités
        </Link>
        <Link to="/pour-les-coachs" className="text-brand-accent hover:underline">
          Espace coach
        </Link>
        <Link to="/tarifs" className="text-brand-accent hover:underline">
          Tarifs
        </Link>
        <Link to="/blog" className="text-brand-accent hover:underline">
          Blog
        </Link>
      </nav>

      <section id="editeur" className="mt-10 space-y-3">
        <h2 className="font-display text-2xl font-black">Éditeur et contact</h2>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-text3">Éditeur</dt>
            <dd className="font-semibold text-text">{LEGAL_PUBLISHER_NAME}</dd>
          </div>
          <div>
            <dt className="text-text3">Adresse</dt>
            <dd className="font-semibold text-text">{LEGAL_PUBLISHER_ADDRESS}</dd>
          </div>
          <div>
            <dt className="text-text3">Contact</dt>
            <dd>
              <a href={supportMailto()} className="font-semibold text-brand-accent hover:underline">
                {SUPPORT_EMAIL}
              </a>
            </dd>
          </div>
          <div>
            <dt className="text-text3">Version</dt>
            <dd className="font-semibold text-text">{APP_VERSION}</dd>
          </div>
        </dl>
        <p className="text-sm text-muted-foreground">
          <Link to={LEGAL_PATHS.help} className="text-brand-accent underline-offset-2 hover:underline">
            Centre d’aide
          </Link>
          {' · '}
          <Link to={LEGAL_PATHS.mentions} className="text-brand-accent underline-offset-2 hover:underline">
            Mentions légales
          </Link>
        </p>
      </section>

      <MarketingCta
        title="Essayez RCoach gratuitement"
        description="Séances, macros et poids dans la même app, sur Android et le web."
      />
    </article>
  )
}
