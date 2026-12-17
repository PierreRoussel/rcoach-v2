import { fieldErrorId } from '@/lib/ui/field-error'
import { cn } from '@/lib/utils'

type FieldErrorProps = Omit<React.ComponentProps<'p'>, 'id'> & {
  /** Id du champ : le message reçoit `fieldErrorId(fieldId)`. */
  fieldId: string
}

/**
 * Message d'erreur sous un champ hors `ui/form` (react-hook-form gère déjà le lien).
 * À combiner avec `fieldErrorProps(fieldId, error)` sur le champ.
 */
export function FieldError({ fieldId, className, children, ...props }: FieldErrorProps) {
  if (!children) {
    return null
  }
  return (
    <p
      data-slot="field-error"
      id={fieldErrorId(fieldId)}
      className={cn('text-sm text-destructive', className)}
      {...props}
    >
      {children}
    </p>
  )
}
