import type { CSSProperties, ReactNode } from 'react'

import { cn } from '@/lib/utils'

/** Écran plein d'une séance : hauteur de l'écran, couleur du format dans `--sport`. */
export function ActivityShell({
  color,
  className,
  testId,
  children,
}: {
  color?: string
  className?: string
  testId?: string
  children: ReactNode
}) {
  return (
    <div
      data-testid={testId}
      className={cn('flex flex-1 flex-col gap-4 tabular-nums', className)}
      style={color ? ({ '--sport': color } as CSSProperties) : undefined}
    >
      {children}
    </div>
  )
}
