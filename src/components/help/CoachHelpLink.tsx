import { HelpLink } from '@/components/help/HelpLink'
import type { CoachHelpSlug } from '@/lib/help/help-meta'

type CoachHelpLinkProps = {
  /** Page d'aide ciblée ; sans slug → sommaire de l'aide coach. */
  slug?: CoachHelpSlug
  /** Sujet lu par les lecteurs d'écran : « Aide : <label> ». */
  label: string
  className?: string
}

/** Bouton rond « ? » vers la page d'aide d'un écran coach. */
export function CoachHelpLink({ slug, label, className }: CoachHelpLinkProps) {
  return (
    <HelpLink
      audience="coach"
      slug={slug}
      label={label}
      className={className}
      testId="coach-help-link"
    />
  )
}
