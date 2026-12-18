import { Link, type LinkProps } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'

import { CoachHelpLink } from '@/components/help/CoachHelpLink'
import { Button } from '@/components/ui/button'
import type { CoachHelpSlug } from '@/lib/help/help-meta'

type CoachDeadEndProps = {
  children: ReactNode
  /** Destination de l'action (ex. liste clients, programmes)… */
  to?: LinkProps['to']
  /** … ou action sur place (ex. ouvrir un éditeur). */
  onAction?: () => void
  actionLabel: string
  tone?: 'error' | 'info'
  /** Titre court au-dessus du message (états vides du premier lancement). */
  title?: string
  /** Icône de l'action ; flèche retour par défaut (page introuvable). */
  actionIcon?: ReactNode
  /** Article d'aide coach lié, affiché en « ? » à côté du titre. */
  help?: { slug: CoachHelpSlug; label: string }
  testId?: string
}

/**
 * Écran ou bloc sans contenu (introuvable, plus rattaché, pas encore de données) :
 * message court + action utile (rule 36 « état vide : message + CTA »), jamais d'impasse.
 */
export function CoachDeadEnd({
  children,
  to,
  onAction,
  actionLabel,
  tone = 'info',
  title,
  actionIcon,
  help,
  testId = 'coach-dead-end',
}: CoachDeadEndProps) {
  return (
    <div className="space-y-3 rounded-[20px] bg-surface p-5" data-testid={testId}>
      {title || help ? (
        <div className="flex items-center justify-between gap-3">
          {title ? <h2 className="text-base font-bold">{title}</h2> : <span />}
          {help ? <CoachHelpLink slug={help.slug} label={help.label} /> : null}
        </div>
      ) : null}
      <p
        className={tone === 'error' ? 'text-sm text-destructive' : 'text-sm text-text2'}
        role={tone === 'error' ? 'alert' : undefined}
      >
        {children}
      </p>
      {onAction ? (
        <Button type="button" variant="tonal" size="sm" onClick={onAction}>
          {actionIcon ?? <ArrowLeft className="size-4" />}
          {actionLabel}
        </Button>
      ) : (
        <Button variant="tonal" size="sm" asChild>
          <Link to={to}>
            {actionIcon ?? <ArrowLeft className="size-4" />}
            {actionLabel}
          </Link>
        </Button>
      )}
    </div>
  )
}
