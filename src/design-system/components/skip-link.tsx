import type { MouseEvent } from 'react'

import { cn } from '@/lib/utils'

type SkipLinkProps = {
  /** Id de la cible (`<main id=… tabIndex={-1}>`). */
  targetId: string
  className?: string
}

/**
 * Lien d'évitement « Aller au contenu » (WCAG 2.4.1) : invisible jusqu'au premier Tab.
 * Le focus est déplacé à la main pour ne pas ajouter de fragment `#` à l'URL du routeur.
 */
export function SkipLink({ targetId, className }: SkipLinkProps) {
  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    const target = document.getElementById(targetId)
    if (!target) {
      return
    }
    event.preventDefault()
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'start' })
  }

  return (
    <a
      href={`#${targetId}`}
      onClick={handleClick}
      data-testid="skip-link"
      className={cn(
        'sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-full focus:bg-cta focus:px-5 focus:text-sm focus:font-bold focus:text-cta-fg',
        className,
      )}
    >
      Aller au contenu
    </a>
  )
}
