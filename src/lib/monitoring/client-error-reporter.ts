import { Capacitor } from '@capacitor/core'

import { isAnonymousCollectionAllowed } from '@/lib/analytics/collection-allowed'
import {
  clientErrorGroupingKey,
  parseClientErrorReport,
  type ClientErrorSource,
} from '@/lib/monitoring/client-error'
import { buildNhostFunctionUrl } from '@/lib/nhost/function-request'

/** Erreurs distinctes envoyées au plus par chargement de l'app. */
export const MAX_REPORTS_PER_LOAD = 5

/** Bruit sans défaut de l'app : réseau coupé, annulations, scripts tiers, transitions. */
const IGNORED =
  /ResizeObserver loop|^(?:Error: )?Script error\.?$|AbortError|NetworkError|Network request failed|Failed to fetch(?! dynamically)|Load failed|ViewTransition|Transition was skipped/i
const EXTENSION_FRAME = /(?:chrome|moz|safari-web)-extension:\/\//

const reported = new Set<string>()
let readRoute: () => string = () => ''

export function resetClientErrorReporterForTests() {
  reported.clear()
  readRoute = () => ''
}

/** Nom du fichier d'entrée, propre à chaque build web (`index-DSkhNE0l`). */
function webBuildId(): string {
  const src = document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/"]')?.src
  return /\/assets\/([\w-]+)\.js/.exec(src ?? '')?.[1] ?? ''
}

async function readVersion(platform: string): Promise<string> {
  try {
    if (platform !== 'android') return webBuildId()
    const { App } = await import('@capacitor/app')
    return (await App.getInfo()).version
  } catch {
    return ''
  }
}

async function send(report: Record<string, string>) {
  try {
    const url = buildNhostFunctionUrl('client-error')
    if (!url) return
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...report, version: await readVersion(report.platform) }),
      keepalive: true,
    })
  } catch {
    // Jamais de nouvel essai ni de rejet : un rejet ici relancerait un signalement.
  }
}

/** Signale une erreur non gérée, une fois par chargement. N'échoue jamais côté appelant. */
export function reportClientError(source: ClientErrorSource, error: unknown): void {
  try {
    if (reported.size >= MAX_REPORTS_PER_LOAD) return
    if (!isAnonymousCollectionAllowed('__rcoachErrorTest') || navigator.onLine === false) return

    const isError = error instanceof Error
    // Un objet quelconque rejeté peut contenir des données : seul son type est signalé.
    const message = isError
      ? `${error.name}: ${error.message}`
      : typeof error === 'string'
        ? error
        : `Valeur rejetée (${error === null ? 'null' : typeof error})`
    const stack = isError ? (error.stack ?? '') : ''
    if (IGNORED.test(message) || EXTENSION_FRAME.test(stack)) return

    const report = parseClientErrorReport({
      platform: Capacitor.getPlatform() === 'android' ? 'android' : 'web',
      source,
      message,
      stack,
      route: readRoute(),
    })
    if (!report) return
    const key = clientErrorGroupingKey(report)
    if (reported.has(key)) return
    reported.add(key)
    void send(report)
  } catch {
    // Le suivi des erreurs ne doit jamais en provoquer une.
  }
}

/** À appeler une fois au démarrage. `getRoute` rend le modèle de la route affichée. */
export function installClientErrorReporting(getRoute: () => string): void {
  readRoute = getRoute
  window.addEventListener('error', (event) => {
    // Sans erreur jointe : script d'une autre origine, rien d'exploitable.
    if (event.error) reportClientError('window', event.error)
  })
  window.addEventListener('unhandledrejection', (event) => {
    reportClientError('promise', event.reason)
  })
}
