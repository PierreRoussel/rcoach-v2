import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { resolveCoachCockpitEntryTarget } from '@/lib/marketing/coach-cockpit-entry'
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
  const { isAuthenticated } = useAuth()
  const target = resolveCoachCockpitEntryTarget(isAuthenticated)

  const label = (
    <>
      {children}
      {showArrow ? <ArrowRight className="size-4" aria-hidden /> : null}
    </>
  )

  if (target.kind === 'cockpit') {
    if (variant === 'button') {
      return (
        <Button
          variant={buttonVariant}
          size={buttonSize}
          className={cn('h-14 w-full shrink-0 px-5 sm:w-auto', className)}
          asChild
        >
          <Link to={target.to} className={linkClassName} onClick={onNavigate}>
            {label}
          </Link>
        </Button>
      )
    }

    return (
      <Link
        to={target.to}
        className={cn(linkClassName, className)}
        onClick={onNavigate}
      >
        {label}
      </Link>
    )
  }

  if (variant === 'button') {
    return (
      <Button
        variant={buttonVariant}
        size={buttonSize}
        className={cn('h-14 w-full shrink-0 px-5 sm:w-auto', className)}
        asChild
      >
        <Link
          to={target.to}
          search={target.search}
          className={linkClassName}
          onClick={onNavigate}
        >
          {label}
        </Link>
      </Button>
    )
  }

  return (
    <Link
      to={target.to}
      search={target.search}
      className={cn(linkClassName, className)}
      onClick={onNavigate}
    >
      {label}
    </Link>
  )
}