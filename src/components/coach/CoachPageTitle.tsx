import { Helmet } from 'react-helmet-async'

import { coachDocumentTitle } from '@/lib/coach/coach-nav'
import { SITE_NAME } from '@/lib/seo/site'

/** Titre d'onglet de la page coach courante (le layout pose « Espace coach » par défaut). */
export function CoachPageTitle({ title }: { title: string | null | undefined }) {
  return (
    <Helmet>
      <title>{coachDocumentTitle(title, SITE_NAME)}</title>
    </Helmet>
  )
}
