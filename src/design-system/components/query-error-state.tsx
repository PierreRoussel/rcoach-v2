import { AlertCircle, RotateCw } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { describeQueryError } from '@/lib/ui/query-error'
import { cn } from '@/lib/utils'

type QueryErrorStateProps = {
  error: unknown
  /** Relance la requête (ex. `refetch`). Sans callback, pas de bouton. */
  onRetry?: () => void
  /** Libellé métier si l'erreur n'est pas réseau (« Impossible de charger le fil. »). */
  fallbackMessage?: string
  className?: string
}

/** Échec de chargement : message FR compréhensible + « Réessayer ». */
export function QueryErrorState({
  error,
  onRetry,
  fallbackMessage,
  className,
}: QueryErrorStateProps) {
  return (
    <div
      role="alert"
      data-testid="query-error-state"
      className={cn('flex flex-col gap-3 rounded-[20px] bg-surface p-5', className)}
    >
      <p className="m-0 flex items-start gap-2 text-sm text-foreground">
        <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
        <span>{describeQueryError(error, fallbackMessage)}</span>
      </p>
      {import.meta.env.DEV && error instanceof Error ? (
        <p className="m-0 break-words font-mono text-xs text-text2">{error.message}</p>
      ) : null}
      {onRetry ? (
        <Button type="button" variant="tonal" className="h-11 self-start px-4" onClick={onRetry}>
          <RotateCw className="size-4" aria-hidden />
          Réessayer
        </Button>
      ) : null}
    </div>
  )
}
