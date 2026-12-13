import { Button } from '@/components/ui/button'
import {
  buildAndroidVerifyCustomSchemeUrl,
  buildAndroidVerifyIntentUrl,
  isAndroidUserAgent,
} from '@/lib/auth/android-verify-open'

type OpenAndroidVerifyAppPanelProps = {
  code: string
  flow?: 'signup' | 'reset'
}

export function OpenAndroidVerifyAppPanel({ code, flow }: OpenAndroidVerifyAppPanelProps) {
  const customSchemeUrl = buildAndroidVerifyCustomSchemeUrl({ code, flow })
  const intentUrl = buildAndroidVerifyIntentUrl({ code, flow })
  const showAndroidIntent =
    typeof navigator !== 'undefined' && isAndroidUserAgent(navigator.userAgent)

  return (
    <div className="flex flex-col gap-4 text-center" role="status">
      <p className="m-0 text-sm leading-relaxed text-text2">
        Cette vérification a été demandée dans l’app RCoach. Rouvrez-la pour terminer — le
        navigateur mail n’a pas la session locale.
      </p>
      <Button variant="pill" className="w-full" asChild>
        <a href={customSchemeUrl}>Ouvrir dans RCoach</a>
      </Button>
      {showAndroidIntent ? (
        <Button variant="tonal" className="w-full" asChild>
          <a href={intentUrl}>Réessayer l’ouverture</a>
        </Button>
      ) : null}
    </div>
  )
}
