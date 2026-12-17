import { AlertCircle, CheckCircle2, Info } from 'lucide-react'

import { cn } from '@/lib/utils'

type FeedbackVariant = 'success' | 'error' | 'info'

type FeedbackMessageProps = React.ComponentProps<'p'> & {
  variant?: FeedbackVariant
  /** Masque l'icône (contextes très compacts). */
  hideIcon?: boolean
}

const VARIANT_ICON = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info,
} satisfies Record<FeedbackVariant, typeof Info>

/** Erreurs annoncées immédiatement, succès/infos poliment (lecteurs d'écran). */
function feedbackRole(variant: FeedbackVariant) {
  return variant === 'error' ? 'alert' : 'status'
}

function FeedbackMessage({
  variant = 'error',
  hideIcon = false,
  className,
  children,
  ...props
}: FeedbackMessageProps) {
  if (!children) {
    return null
  }

  const Icon = VARIANT_ICON[variant]

  return (
    <p
      data-slot="feedback-message"
      data-variant={variant}
      role={feedbackRole(variant)}
      className={cn(
        'text-sm',
        variant === 'success' && 'text-success',
        variant === 'error' && 'text-destructive',
        variant === 'info' && 'text-muted-foreground',
        className,
      )}
      {...props}
    >
      {hideIcon ? null : (
        // L'icône double la couleur : l'info n'est jamais portée par la couleur seule.
        <Icon
          aria-hidden="true"
          className="mr-1.5 inline-block size-4 shrink-0 align-[-0.1875em]"
        />
      )}
      {children}
    </p>
  )
}

export { FeedbackMessage }
