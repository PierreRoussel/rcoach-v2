import { Link } from '@tanstack/react-router'
import { Fragment, type ReactNode } from 'react'

import { AppReturnNav } from '@/components/legal/AppReturnNav'
import { LegalLinksRow } from '@/components/legal/LegalLinksRow'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { BrandLogo } from '@/design-system'
import { SUPPORT_EMAIL, supportMailto } from '@/lib/legal/config'

export type HelpCrumb = { name: string; path: string }

/** Fil d'Ariane visible ; le dernier élément est la page courante. */
export function HelpBreadcrumb({ items }: { items: HelpCrumb[] }) {
  return (
    <Breadcrumb aria-label="Fil d’Ariane">
      <BreadcrumbList>
        {items.map((item, index) => {
          const last = index === items.length - 1
          return (
            <Fragment key={item.path}>
              <BreadcrumbItem>
                {last ? (
                  <BreadcrumbPage>{item.name}</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink asChild>
                    <Link to={item.path}>{item.name}</Link>
                  </BreadcrumbLink>
                )}
              </BreadcrumbItem>
              {last ? null : <BreadcrumbSeparator />}
            </Fragment>
          )
        })}
      </BreadcrumbList>
    </Breadcrumb>
  )
}

/** Carte « Besoin d'aide ? » en bas des pages d'aide. */
export function HelpContactCard({ subject }: { subject: string }) {
  return (
    <section className="rounded-[20px] bg-surface p-5" aria-labelledby="help-contact-title">
      <h2 id="help-contact-title" className="text-base font-bold">
        Vous n’avez pas trouvé votre réponse ?
      </h2>
      <p className="mt-1 text-sm text-text2">
        Écrivez-nous en décrivant l’écran concerné : nous répondons par email.
      </p>
      <a
        href={supportMailto(subject)}
        className="mt-3 inline-flex text-sm font-semibold text-brand-accent underline-offset-2 hover:underline"
      >
        {SUPPORT_EMAIL}
      </a>
    </section>
  )
}

/** Gabarit commun des pages du centre d'aide (hors `/help` historique). */
export function HelpShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-svh bg-background">
      <div className="mx-auto max-w-3xl px-5 py-8">
        <AppReturnNav className="mb-4" />
        <Link to="/" aria-label="Accueil RCoach" className="inline-flex">
          <BrandLogo compact />
        </Link>
        <div className="mt-8">{children}</div>
        <footer className="mt-12 border-t border-line pt-6">
          <LegalLinksRow includeCgv className="justify-start" />
        </footer>
      </div>
    </div>
  )
}
