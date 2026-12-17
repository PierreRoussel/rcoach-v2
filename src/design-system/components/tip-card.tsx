import { Lightbulb, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type TipCardProps = {
  children: ReactNode
  onDismiss: () => void
  icon?: LucideIcon
  className?: string
  'data-testid'?: string
}

/** Conseil de découverte (geste caché…) : carte `surface2` + « Compris ». */
export function TipCard({
  children,
  onDismiss,
  icon: Icon = Lightbulb,
  className,
  'data-testid': testId,
}: TipCardProps) {
  return (
    <div
      role="note"
      data-testid={testId}
      className={cn(
        'flex items-center gap-3 rounded-[20px] bg-surface2 px-4 py-3 animate-in fade-in motion-reduce:animate-none',
        className,
      )}
    >
      <Icon className="size-5 shrink-0 text-accent-ui" aria-hidden />
      <p className="m-0 min-w-0 flex-1 text-sm leading-snug text-foreground">{children}</p>
      <Button
        type="button"
        variant="ghost"
        className="h-11 shrink-0 px-3 text-sm font-semibold"
        onClick={onDismiss}
      >
        Compris
      </Button>
    </div>
  )
}
