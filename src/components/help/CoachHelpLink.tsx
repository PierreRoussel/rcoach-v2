import { CircleHelp } from 'lucide-react'

import { StandaloneDocumentLink } from '@/components/legal/StandaloneDocumentLink'
import { COACH_HELP_PATH, helpArticlePath, type CoachHelpSlug } from '@/lib/help/help-meta'
import { cn } from '@/lib/utils'

type CoachHelpLinkProps = {
  /** Page d'aide ciblée ; sans slug → sommaire de l'aide coach. */
  slug?: CoachHelpSlug
  /** Sujet lu par les lecteurs d'écran : « Aide : <label> ». */
  label: string
  className?: string
}

/**
 * Bouton rond « ? » vers la page d'aide d'un écran coach. Dans l'app Android
 * (pages d'aide absentes du shell), le lien s'ouvre dans le navigateur.
 */
export function CoachHelpLink({ slug, label, className }: CoachHelpLinkProps) {
  return (
    <StandaloneDocumentLink
      path={slug ? helpArticlePath('coach', slug) : COACH_HELP_PATH}
      aria-label={`Aide : ${label}`}
      title={`Aide : ${label}`}
      data-testid="coach-help-link"
      className={cn(
        'inline-grid size-11 shrink-0 place-items-center rounded-full bg-surface2 text-text2 transition-colors hover:text-foreground focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus',
        className,
      )}
    >
      <CircleHelp className="size-5" aria-hidden />
    </StandaloneDocumentLink>
  )
}
