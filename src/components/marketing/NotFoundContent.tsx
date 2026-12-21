import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { NOT_FOUND_LINKS, NOT_FOUND_PATH } from '@/content/marketing/not-found'
import { PageMeta } from '@/lib/seo/PageMeta'

/**
 * Page introuvable du site public. Aucune redirection : le serveur renvoie
 * un vrai 404 (soft 404 évité) et le visiteur garde l'URL qu'il a saisie.
 */
export function NotFoundContent() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-16 md:py-24">
      <PageMeta
        title="Page introuvable"
        description="Cette page n'existe pas ou a été déplacée. Retrouvez les exercices, les calculateurs, le blog et les tarifs RCoach."
        path={NOT_FOUND_PATH}
        noIndex
        followLinks
      />
      <p className="text-sm font-semibold text-brand-accent">Erreur 404</p>
      <h1 className="mt-2 text-4xl font-bold tracking-tight md:text-5xl">Page introuvable</h1>
      <p className="mt-4 max-w-xl text-base leading-relaxed text-text2 md:text-lg">
        Cette adresse ne correspond à aucune page. Elle a peut-être été déplacée, ou une faute
        s'est glissée dans le lien.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Button variant="pill" size="lg" className="h-14 w-full px-7 sm:w-auto" asChild>
          <Link to="/">Retour à l'accueil</Link>
        </Button>
      </div>
      <h2 className="mt-14 text-base font-bold">Pages les plus consultées</h2>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">
        {NOT_FOUND_LINKS.map((item) => (
          <li key={item.to}>
            <Link
              to={item.to}
              className="flex items-center justify-between gap-3 rounded-[20px] bg-surface p-5 transition-colors hover:bg-surface2"
            >
              <span>
                <span className="block font-bold">{item.label}</span>
                <span className="block text-sm text-text2">{item.hint}</span>
              </span>
              <ArrowRight className="size-5 shrink-0 text-text3" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </main>
  )
}
