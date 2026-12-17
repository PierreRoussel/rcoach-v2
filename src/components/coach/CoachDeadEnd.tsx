import { Link, type LinkProps } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'

type CoachDeadEndProps = {
  children: ReactNode
  /** Destination de sortie (ex. liste clients, programmes). */
  to: LinkProps['to']
  actionLabel: string
  tone?: 'error' | 'info'
}

/**
 * Écran sans contenu (introuvable, plus rattaché) : message court + action de sortie
 * (rule 36 « état vide : message + CTA »), au lieu d'une impasse.
 */
export function CoachDeadEnd({ children, to, actionLabel, tone = 'info' }: CoachDeadEndProps) {
  return (
    <div className="space-y-3 rounded-[20px] bg-surface p-5" data-testid="coach-dead-end">
      <p
        className={tone === 'error' ? 'text-sm text-destructive' : 'text-sm text-text2'}
        role={tone === 'error' ? 'alert' : undefined}
      >
        {children}
      </p>
      <Button variant="tonal" size="sm" asChild>
        <Link to={to}>
          <ArrowLeft className="size-4" />
          {actionLabel}
        </Link>
      </Button>
    </div>
  )
}
