import { CircleHelp } from 'lucide-react'

import { StandaloneDocumentLink } from '@/components/legal/StandaloneDocumentLink'
import { HELP_AUDIENCES, helpArticlePath, type HelpAudience } from '@/lib/help/help-meta'
import { cn } from '@/lib/utils'

type HelpLinkProps = {
  audience: HelpAudience
  /** Page d'aide ciblée ; sans slug → sommaire de l'aide de ce public. */
  slug?: string
  /** Sujet lu par les lecteurs d'écran : « Aide : <label> ». */
  label: string
  className?: string
  testId?: string
}

/**
 * Bouton rond « ? » vers une page d'aide (coach ou athlète). Dans l'app Android
 * (pages d'aide absentes du shell), le lien s'ouvre dans le navigateur.
 */
export function HelpLink({
  audience,
  slug,
  label,
  className,
  testId = 'help-link',
}: HelpLinkProps) {
  return (
    <StandaloneDocumentLink
      path={slug ? helpArticlePath(audience, slug) : HELP_AUDIENCES[audience].path}
      aria-label={`Aide : ${label}`}
      title={`Aide : ${label}`}
      data-testid={testId}
      className={cn(
        'inline-grid size-11 shrink-0 place-items-center rounded-full bg-surface2 text-text2 transition-colors hover:text-foreground focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus',
        className,
      )}
    >
      <CircleHelp className="size-5" aria-hidden />
    </StandaloneDocumentLink>
  )
}
