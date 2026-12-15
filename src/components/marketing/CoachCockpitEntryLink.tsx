import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type CoachCockpitEntryLinkProps = {
  className?: string
  linkClassName?: string
  onNavigate?: () => void
  /** Nav text link vs marketing CTA button */
  variant?: 'nav' | 'button'
  buttonVariant?: 'soft' | 'tonal'
  buttonSize?: 'default' | 'sm' | 'lg'
  showArrow?: boolean
  children?: React.ReactNode
}

/**
 * Entrée vers `/coach` pour tous : le layout coach affiche l'ERP aux coachs et la landing
 * de conversion aux autres (visiteurs compris) — pas de détour par le login.
 */
export function CoachCockpitEntryLink({
  className,
  linkClassName,
  onNavigate,
  variant = 'nav',
  buttonVariant = 'soft',
  buttonSize = 'lg',
  showArrow = false,
  children = 'Coach',
}: CoachCockpitEntryLinkProps) {
  const label = (
    <>
      {children}
      {showArrow ? <ArrowRight className="size-4" aria-hidden /> : null}
    </>
  )

  if (variant === 'button') {
    return (
      <Button
        variant={buttonVariant}
        size={buttonSize}
        className={cn('h-14 w-full shrink-0 px-5 sm:w-auto', className)}
        asChild
      >
        <Link to="/coach" className={linkClassName} onClick={onNavigate}>
          {label}
        </Link>
      </Button>
    )
  }

  return (
    <Link to="/coach" className={cn(linkClassName, className)} onClick={onNavigate}>
      {label}
    </Link>
  )
}
