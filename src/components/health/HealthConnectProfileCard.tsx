import { StandaloneDocumentLink } from '@/components/legal/StandaloneDocumentLink'
import { Capacitor } from '@capacitor/core'
import { Activity, ExternalLink, Link2, Unlink } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Pill } from '@/design-system'
import type { HealthConnectAvailability } from '@rcoach/capacitor-health-connect'
import {
  getHealthConnectAvailability,
  getHealthConnectPermissionStatus,
  openHealthConnectSettings,
  requestHealthConnectPermissions,
} from '@/lib/health/health-connect-bridge'
import { LEGAL_PATHS } from '@/lib/legal/config'
import {
  isHealthConnectSyncEnabled,
  setHealthConnectSyncEnabled,
} from '@/lib/health/health-connect-preferences'
import {
  canStartHealthConnectActivation,
  HEALTH_DATA_CONSENT_LABEL,
  recordHealthDataConsent,
  requiresHealthDataConsent,
} from '@/lib/health/health-data-consent'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { describeActionError } from '@/lib/ui/query-error'

const HEALTH_CONNECT_PLAY_STORE_URL =
  'https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata'

const HEALTH_CONNECT_STATUS_TIMEOUT_MS = 8_000

async function withTimeout<T>(promise: Promise<T>, fallback: T, timeoutMs = HEALTH_CONNECT_STATUS_TIMEOUT_MS) {
  let timeoutId: ReturnType<typeof setTimeout> | undefined

  try {
    return await Promise.race([
      promise,
      new Promise<T>((resolve) => {
        timeoutId = setTimeout(() => resolve(fallback), timeoutMs)
      }),
    ])
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId)
    }
  }
}

type ConnectionState =
  | 'unsupported'
  | 'not_installed'
  | 'not_supported'
  | 'disconnected'
  | 'permissions_missing'
  | 'connected'

function resolveConnectionState(
  availability: HealthConnectAvailability | null,
  syncEnabled: boolean,
  permissionsGranted: boolean,
): ConnectionState {
  if (availability === null) {
    return 'unsupported'
  }

  if (availability === 'NotInstalled') {
    return 'not_installed'
  }

  if (availability !== 'Available') {
    return 'not_supported'
  }

  if (syncEnabled && permissionsGranted) {
    return 'connected'
  }

  if (syncEnabled && !permissionsGranted) {
    return 'permissions_missing'
  }

  return 'disconnected'
}

function statusPill(state: ConnectionState) {
  switch (state) {
    case 'connected':
      return (
        <Pill tone="default">
          <Link2 className="size-3" />
          Compte lié
        </Pill>
      )
    case 'permissions_missing':
      return (
        <Pill tone="accent">
          <Link2 className="size-3" />
          Autorisations requises
        </Pill>
      )
    case 'not_installed':
      return <Pill tone="accent">A installer</Pill>
    case 'not_supported':
      return <Pill tone="default">Indisponible</Pill>
    case 'unsupported':
      return <Pill tone="default">Android uniquement</Pill>
    default:
      return <Pill tone="default">Non connecté</Pill>
  }
}

function statusDescription(state: ConnectionState) {
  switch (state) {
    case 'connected':
      return 'Vos séances terminées sont envoyées automatiquement vers Health Connect (Google Fit, Samsung Health, etc.).'
    case 'permissions_missing':
      return "La synchronisation est activée mais Health Connect n'a pas les autorisations nécessaires."
    case 'not_installed':
      return 'Installez Health Connect depuis le Play Store pour lier votre compte et synchroniser vos séances.'
    case 'not_supported':
      return "Health Connect n'est pas disponible sur cet appareil."
    case 'unsupported':
      return "Disponible sur l'application Android. Installez l'APK pour connecter Health Connect."
    default:
      return 'Liez Health Connect pour enregistrer vos séances de musculation dans votre écosystème santé Google.'
  }
}

export function HealthConnectProfileCard() {
  const isAndroid =
    Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'

  const [syncEnabled, setSyncEnabled] = useState(() => isHealthConnectSyncEnabled())
  const [connectionState, setConnectionState] = useState<ConnectionState>('unsupported')
  const [isLoading, setIsLoading] = useState(isAndroid)
  const [isConnecting, setIsConnecting] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [messageVariant, setMessageVariant] = useState<'success' | 'error' | 'info'>('info')
  // Consentement art. 9 : jamais pré-coché, redemandé à chaque activation.
  const [healthConsentChecked, setHealthConsentChecked] = useState(false)
  const { nhost } = useAuth()

  function showMessage(
    text: string,
    variant: 'success' | 'error' | 'info' = 'info',
  ) {
    setMessage(text)
    setMessageVariant(variant)
  }

  const refreshStatus = useCallback(async () => {
    if (!isAndroid) {
      setConnectionState('unsupported')
      setIsLoading(false)
      return
    }

    setIsLoading(true)

    try {
      const availability = await withTimeout(
        getHealthConnectAvailability(),
        null,
      )
      const permissions = await withTimeout(
        getHealthConnectPermissionStatus(),
        { granted: false, available: false },
      )
      const enabled = isHealthConnectSyncEnabled()
      setSyncEnabled(enabled)
      setConnectionState(
        resolveConnectionState(
          availability,
          enabled,
          permissions.granted,
        ),
      )

      if (availability === null && permissions.available === false) {
        showMessage(
          'Impossible de joindre Health Connect. Réessayez ou ouvrez les autorisations manuellement.',
          'error',
        )
      }
    } finally {
      setIsLoading(false)
    }
  }, [isAndroid])

  useEffect(() => {
    void refreshStatus()
  }, [refreshStatus])

  async function persistHealthDataConsent(granted: boolean) {
    try {
      await recordHealthDataConsent(nhost, granted)
    } catch (consentError) {
      // Copie locale conservée ; l'enregistrement serveur sera refait à la prochaine activation.
      if (import.meta.env.DEV) {
        console.warn('[health] record_health_data_consent failed', consentError)
      }
    }
  }

  async function handleConnect() {
    setMessage(null)

    if (!canStartHealthConnectActivation({ connectionState, consentChecked: healthConsentChecked })) {
      showMessage('Cochez la case de consentement aux données de santé pour continuer.', 'error')
      return
    }

    setIsConnecting(true)

    try {
      const availability = await getHealthConnectAvailability()

      if (availability === 'NotInstalled') {
        window.open(HEALTH_CONNECT_PLAY_STORE_URL, '_blank')
        showMessage('Installez Health Connect, puis revenez ici pour connecter.', 'info')
        return
      }

      if (availability !== 'Available') {
        showMessage("Health Connect n'est pas disponible sur cet appareil.", 'error')
        return
      }

      const permissionResult = await requestHealthConnectPermissions()
      if (!permissionResult.granted) {
        showMessage(
          'Autorisations refusées ou indisponibles. Ouvrez « Gérer les autorisations » et accordez l’accès aux séances et à la fréquence cardiaque.',
          'error',
        )
        setHealthConnectSyncEnabled(false)
        setSyncEnabled(false)
        await refreshStatus()
        return
      }

      setHealthConnectSyncEnabled(true)
      setSyncEnabled(true)
      setHealthConsentChecked(false)
      await persistHealthDataConsent(true)
      showMessage('Compte Health Connect lié avec succès.', 'success')
      await refreshStatus()
    } catch (connectError) {
      showMessage(
        describeActionError(connectError, 'Impossible de connecter Health Connect.'),
        'error',
      )
    } finally {
      setIsConnecting(false)
    }
  }

  async function handleDisconnect() {
    setMessage(null)
    setHealthConnectSyncEnabled(false)
    setSyncEnabled(false)
    await persistHealthDataConsent(false)
    showMessage('Synchronisation Health Connect désactivée.', 'success')
    await refreshStatus()
  }

  async function handleSyncToggle(checked: boolean) {
    setMessage(null)

    if (!checked) {
      await handleDisconnect()
      return
    }

    await handleConnect()
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface2 text-sage">
              <Activity className="size-5" />
            </div>
            <div>
              <CardTitle className="text-base">Santé Connect</CardTitle>
            </div>
          </div>
          {!isLoading ? statusPill(connectionState) : null}
        </div>
      </CardHeader>

      <CardContent className="space-y-4 pt-4">
        {isLoading ? (
          <p className="text-sm text-text2">Vérification de la connexion…</p>
        ) : (
          <p className="text-sm leading-relaxed text-text2">
            {statusDescription(connectionState)}
          </p>
        )}

        <p className="text-xs text-text2">
          <StandaloneDocumentLink
            path={LEGAL_PATHS.privacy}
            className="text-brand-accent underline underline-offset-2"
          >
            Politique de confidentialité
          </StandaloneDocumentLink>
          {' · '}
          <StandaloneDocumentLink
            path={LEGAL_PATHS.healthConnect}
            className="text-brand-accent underline underline-offset-2"
          >
            Données Health Connect
          </StandaloneDocumentLink>{' '}
          — données santé traitées uniquement si vous activez la synchronisation.
        </p>

        {!isLoading && requiresHealthDataConsent(connectionState) ? (
          <div className="flex items-start gap-3 rounded-[12px] bg-surface2 px-3 py-2.5">
            <Checkbox
              id="healthDataConsent"
              checked={healthConsentChecked}
              onCheckedChange={(value) => setHealthConsentChecked(value === true)}
              className="mt-0.5 size-5 shrink-0"
            />
            <Label
              htmlFor="healthDataConsent"
              className="text-xs font-normal leading-[1.45] text-text2"
            >
              {HEALTH_DATA_CONSENT_LABEL}
            </Label>
          </div>
        ) : null}

        {message ? (
          <FeedbackMessage variant={messageVariant}>{message}</FeedbackMessage>
        ) : null}

        {connectionState === 'connected' ? (
          <div className="flex items-center justify-between gap-4 rounded-[12px] bg-surface2 px-3 py-2.5">
            <div className="space-y-0.5">
              <Label htmlFor="healthConnectSync" className="text-sm font-semibold">
                Synchroniser les séances
              </Label>
              <p className="text-xs text-text2">
                Envoi automatique à la fin de chaque séance.
              </p>
            </div>
            <Switch
              id="healthConnectSync"
              checked={syncEnabled}
              onCheckedChange={(checked) => void handleSyncToggle(checked)}
            />
          </div>
        ) : null}

        <div className="flex flex-col gap-2 sm:flex-row">
          {connectionState !== 'connected' ? (
            <Button
              type="button"
              variant="soft"
              className="flex-1"
              disabled={
                isLoading ||
                isConnecting ||
                connectionState === 'unsupported' ||
                !canStartHealthConnectActivation({
                  connectionState,
                  consentChecked: healthConsentChecked,
                })
              }
              onClick={() => void handleConnect()}
            >
              <Link2 className="size-4" />
              {isConnecting ? 'Connexion…' : 'Connecter Health Connect'}
            </Button>
          ) : (
            <Button
              type="button"
              variant="soft"
              className="flex-1"
              onClick={() => void handleDisconnect()}
            >
              <Unlink className="size-4" />
              Déconnecter
            </Button>
          )}

          {isAndroid && connectionState !== 'unsupported' ? (
            <Button
              type="button"
              variant="soft"
              className="flex-1"
              onClick={() => void openHealthConnectSettings()}
            >
              <ExternalLink className="size-4" />
              Gérer les autorisations
            </Button>
          ) : null}
        </div>

        {connectionState === 'not_installed' ? (
          <Button
            type="button"
            variant="soft"
            className="w-full"
            onClick={() => window.open(HEALTH_CONNECT_PLAY_STORE_URL, '_blank')}
          >
            Installer Health Connect
          </Button>
        ) : null}
      </CardContent>
    </Card>
  )
}
