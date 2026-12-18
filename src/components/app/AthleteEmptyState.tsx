import type { ReactNode } from 'react'

import { HelpLink } from '@/components/help/HelpLink'
import type { AthleteHelpSlug } from '@/lib/help/help-meta'
import { cn } from '@/lib/utils'

type AthleteEmptyStateProps = {
  title: string
  /** Quoi faire, en une ou deux phrases. */
  children: ReactNode
  /** Action principale puis secondaires (boutons / liens). */
  actions?: ReactNode
  /** Guide d'aide athlète lié, en « ? » à côté du titre. */
  help?: { slug: AthleteHelpSlug; label: string }
  /** `inset` : dans une carte (fond surface2) ; `card` : bloc autonome (fond surface). */
  variant?: 'inset' | 'card'
  className?: string
  testId?: string
}

/**
 * État vide athlète (premier lancement) : titre, consigne, action suivante et guide d'aide
 * (rule 36 « état vide : message court + CTA », sans compteur à 0 ni graphique vide).
 */
export function AthleteEmptyState({
  title,
  children,
  actions,
  help,
  variant = 'inset',
  className,
  testId,
}: AthleteEmptyStateProps) {
  // Dans une carte qui a déjà son titre (h2), l'état vide est un sous-titre.
  const Heading = variant === 'inset' ? 'h3' : 'h2'
  return (
    <section
      className={cn(
        'space-y-3',
        variant === 'inset' ? 'rounded-[12px] bg-surface2 p-5' : 'rounded-[20px] bg-surface p-5',
        className,
      )}
      data-testid={testId}
    >
      <div className="flex items-center justify-between gap-3">
        <Heading className="m-0 text-base font-bold">{title}</Heading>
        {help ? (
          <HelpLink
            audience="athlete"
            slug={help.slug}
            label={help.label}
            className={variant === 'inset' ? 'bg-surface' : undefined}
          />
        ) : null}
      </div>
      <p className="m-0 text-sm text-text2">{children}</p>
      {actions ? <div className="flex flex-col gap-2 pt-1">{actions}</div> : null}
    </section>
  )
}
