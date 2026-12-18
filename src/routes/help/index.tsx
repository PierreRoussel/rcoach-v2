import { createFileRoute, Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'

import { AppReturnNav } from '@/components/legal/AppReturnNav'
import { JsonLdScript } from '@/components/marketing/JsonLdScript'
import { LegalLinksRow } from '@/components/legal/LegalLinksRow'
import {
  ACCOUNT_DELETION_IN_APP_STEPS,
  DATA_EXPORT_IN_APP_STEPS,
} from '@/content/legal/account-deletion'
import { BrandLogo } from '@/design-system'
import {
  LEGAL_PATHS,
  SUPPORT_EMAIL,
  supportMailto,
} from '@/lib/legal/config'
import { PageMeta } from '@/lib/seo/PageMeta'
import { faqPageJsonLd } from '@/lib/seo/json-ld'

export const Route = createFileRoute('/help/')({
  component: HelpPage,
})

const faqItems = [
  {
    question: 'Comment supprimer mon compte ?',
    answer:
      `Ouvrez ${ACCOUNT_DELETION_IN_APP_STEPS.join(' → ')}. Sans l’application, la procédure et les données conservées sont détaillées sur la page « Supprimer son compte ».`,
  },
  {
    question: 'Comment exporter mes données ?',
    answer: `Ouvrez ${DATA_EXPORT_IN_APP_STEPS.join(' → ')} : vous téléchargez une archive ZIP avec toutes vos données (JSON) et des CSV de vos séances, de votre journal alimentaire et de vos pesées. Le fichier des séances suit le format Hevy / Strong. Sans accès à l’application, écrivez à ${SUPPORT_EMAIL} depuis l’adresse email de votre compte : réponse sous 30 jours.`,
  },
  {
    question: 'Comment gérer mon abonnement Premium ?',
    answer:
      'Depuis Profil → Abonnement, ou via Google Play (Android) / Stripe (web) selon votre mode de paiement.',
  },
  {
    question: 'Je n’ai pas reçu l’email de confirmation',
    answer:
      'Vérifiez les spams. Si le problème persiste, contactez le support avec votre adresse email.',
  },
] as const

function HelpPage() {
  return (
    <div className="mx-auto max-w-2xl bg-background px-4 py-8">
      <PageMeta
        title="Aide et support"
        description="Aide RCoach : guides de l’application et de l’espace coach, suppression de compte, export des données, abonnement Premium et contact du support."
        path="/help"
      />
      <JsonLdScript data={faqPageJsonLd([...faqItems])} />
      <AppReturnNav className="mb-4" />
      <BrandLogo compact />
      <header className="mt-8 space-y-2">
        <h1 className="font-display text-[28px] font-bold leading-tight">Aide & support</h1>
        <p className="text-muted-foreground">
          Besoin d’aide ? Notre équipe vous répond par email.
        </p>
      </header>

      <section className="mt-8 rounded-[20px] bg-surface p-5">
        <h2 className="font-display text-lg font-bold">Nous contacter</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Décrivez votre problème (compte, abonnement, bug, données personnelles).
        </p>
        <a
          href={supportMailto('Demande support RCoach')}
          className="mt-4 inline-flex text-base font-semibold text-brand-accent underline-offset-2 hover:underline"
        >
          {SUPPORT_EMAIL}
        </a>
      </section>

      <section className="mt-8">
        <h2 className="font-display text-lg font-bold">Guides</h2>
        <Link
          to="/help/athlete"
          className="mt-3 flex items-center justify-between gap-3 rounded-[20px] bg-surface px-5 py-4 transition-colors hover:bg-surface2 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus"
          data-testid="help-athlete-entry"
        >
          <span>
            <span className="block text-base font-bold">Aide de l’application</span>
            <span className="block text-sm text-text2">
              Objectifs, journal alimentaire, séances, records, montre et coach.
            </span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-text3" aria-hidden />
        </Link>
        <Link
          to="/help/coach"
          className="mt-2 flex items-center justify-between gap-3 rounded-[20px] bg-surface px-5 py-4 transition-colors hover:bg-surface2 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus"
          data-testid="help-coach-entry"
        >
          <span>
            <span className="block text-base font-bold">Aide de l’espace coach</span>
            <span className="block text-sm text-text2">
              Inviter vos clients, construire un programme, suivre la progression.
            </span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-text3" aria-hidden />
        </Link>
      </section>

      <section className="mt-10 space-y-6">
        <h2 className="font-display text-lg font-bold">Questions fréquentes</h2>
        {faqItems.map((item) => (
          <div key={item.question}>
            <h3 className="text-sm font-semibold">{item.question}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{item.answer}</p>
          </div>
        ))}
        <p className="text-sm">
          <Link
            to={LEGAL_PATHS.accountDeletion}
            className="font-medium text-brand-accent underline-offset-2 hover:underline"
          >
            Supprimer son compte et ses données
          </Link>
        </p>
      </section>

      <section className="mt-10">
        <h2 className="mb-3 font-display text-lg font-bold">Informations légales</h2>
        <LegalLinksRow includeCgv includeAccountDeletion className="justify-start" />
        <p className="mt-4 text-sm">
          <Link to={LEGAL_PATHS.about} className="text-brand-accent underline-offset-2 hover:underline">
            À propos de RCoach
          </Link>
        </p>
      </section>
    </div>
  )
}
