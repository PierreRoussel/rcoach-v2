import {
  type ErrorComponentProps,
  Link,
  useRouter,
  useRouterState,
} from '@tanstack/react-router'
import { AlertTriangle } from 'lucide-react'
import { useEffect } from 'react'

import { Button } from '@/components/ui/button'
import { reportClientError } from '@/lib/monitoring/client-error-reporter'
import {
  classifyRouteError,
  resolveErrorHomeTarget,
  ROUTE_ERROR_COPY,
} from '@/lib/router/route-error'

/**
 * Écran d'erreur générique du routeur (athlète, coach, public) — remplace
 * « Something went wrong! » de TanStack.
 */
export function RouteErrorFallback({ error, reset }: ErrorComponentProps) {
  const router = useRouter()
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const kind = classifyRouteError(error)
  const copy = ROUTE_ERROR_COPY[kind]
  const home = resolveErrorHomeTarget(
    pathname,
    import.meta.env.VITE_BUILD_TARGET === 'android',
  )

  useEffect(() => {
    console.error('[route-error]', error)
    reportClientError('route', error)
  }, [error])

  function handleRetry() {
    if (kind === 'chunk') {
      window.location.reload()
      return
    }
    reset()
    void router.invalidate()
  }

  return (
    <div
      role="alert"
      data-testid="route-error"
      className="mx-auto flex min-h-[60svh] w-full max-w-md flex-col justify-center px-5 py-10"
    >
      <div className="space-y-5 rounded-[20px] bg-surface p-6">
        <div className="flex size-12 items-center justify-center rounded-full bg-surface2">
          <AlertTriangle className="size-6 text-flame" aria-hidden />
        </div>
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-bold text-foreground">{copy.title}</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">{copy.description}</p>
          {import.meta.env.DEV && error instanceof Error ? (
            <p className="break-words font-mono text-xs text-muted-foreground">
              {error.message}
            </p>
          ) : null}
        </div>
        <div className="space-y-3">
          <Button type="button" variant="pill" onClick={handleRetry}>
            {copy.retryLabel}
          </Button>
          <Button variant="tonal" className="h-12 w-full" asChild>
            <Link to={home} reloadDocument={kind === 'chunk'}>
              Retour à l&apos;accueil
            </Link>
          </Button>
        </div>
      </div>
    </div>
  )
}
