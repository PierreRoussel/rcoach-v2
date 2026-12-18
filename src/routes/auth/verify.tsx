import { Capacitor } from '@capacitor/core'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { z } from 'zod'

import { AuthMobileShell } from '@/components/auth/AuthMobileShell'
import { OpenAndroidVerifyAppPanel } from '@/components/auth/OpenAndroidVerifyAppPanel'
import { isAndroidUserAgent } from '@/lib/auth/android-verify-open'
import {
  establishSessionFromRefreshToken,
  readRefreshTokenFromUrl,
  scrubSensitiveAuthParamsFromUrl,
} from '@/lib/auth/email-link-session'
import { ensureAuthenticatedProfile, resolvePostAuthDestination } from '@/lib/auth/guards'
import { takePendingReturnTo } from '@/lib/auth/post-auth-redirect'
import { exchangeAuthCode, isPkceSessionMissingError } from '@/lib/auth/pkce-flow'
import { syncOAuthProfile } from '@/lib/auth/sync-oauth-profile'
import { recordLegalConsent } from '@/lib/legal/record-legal-consent'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { describeActionError } from '@/lib/ui/query-error'

export const Route = createFileRoute('/auth/verify')({
  validateSearch: z.object({
    code: z.string().optional(),
    refreshToken: z.string().optional(),
    flow: z.enum(['signup', 'reset']).optional(),
    returnTo: z.string().optional(),
    error: z.string().optional(),
    errorDescription: z.string().optional(),
  }),
  component: VerifyPage,
})

function VerifyPage() {
  const { nhost } = useAuth()
  const navigate = useNavigate()
  const search = Route.useSearch()
  const [status, setStatus] = useState<'verifying' | 'error' | 'open-android-app'>('verifying')
  const [error, setError] = useState<string | null>(null)
  const handledRef = useRef<string | null>(null)

  useEffect(() => {
    const oauthError = search.error
    if (oauthError) {
      setStatus('error')
      setError(search.errorDescription ?? 'La connexion Google a échoué.')
      return
    }

    const refreshToken = readRefreshTokenFromUrl(
      search.refreshToken,
      typeof window !== 'undefined' ? window.location.hash : '',
    )
    const code = search.code
    const handleKey = refreshToken ? `rt:${refreshToken}` : code ? `code:${code}` : null

    if (!handleKey) {
      setStatus('error')
      setError('Lien de vérification invalide.')
      return
    }

    if (handledRef.current === handleKey) {
      return
    }
    handledRef.current = handleKey

    // Lien e-mail : intention dans l'URL ; Google : mémorisée avant la redirection.
    const pendingReturnTo = takePendingReturnTo()
    const returnTo = search.returnTo ?? pendingReturnTo

    async function verify() {
      try {
        if (refreshToken) {
          const session = await establishSessionFromRefreshToken(nhost, refreshToken)
          scrubSensitiveAuthParamsFromUrl()

          const userId = session.user?.id
          if (userId) {
            await ensureAuthenticatedProfile()
            await recordLegalConsent(nhost)
            if (session.user) {
              await syncOAuthProfile(nhost, session.user)
            }
          }

          if (search.flow === 'reset') {
            await navigate({ to: '/auth/reset-password' })
            return
          }

          await navigate({ to: await resolvePostAuthDestination(returnTo) })
          return
        }

        if (!code) {
          throw new Error('Lien de vérification invalide.')
        }

        const session = await exchangeAuthCode(nhost, code)
        scrubSensitiveAuthParamsFromUrl()
        const userId = session.user?.id

        if (userId) {
          await ensureAuthenticatedProfile()
          await recordLegalConsent(nhost)
          if (session.user) {
            await syncOAuthProfile(nhost, session.user)
          }
        }

        if (search.flow === 'reset') {
          await navigate({ to: '/auth/reset-password' })
          return
        }

        await navigate({ to: await resolvePostAuthDestination(returnTo) })
      } catch (verifyError) {
        handledRef.current = null

        const onAndroidBrowser =
          !Capacitor.isNativePlatform() &&
          typeof navigator !== 'undefined' &&
          isAndroidUserAgent(navigator.userAgent)

        // Legacy / OAuth PKCE mishap: code without verifier on Android → open the app.
        if (code && isPkceSessionMissingError(verifyError) && onAndroidBrowser) {
          setStatus('open-android-app')
          setError(null)
          return
        }

        setStatus('error')
        setError(
          describeActionError(verifyError, 'La vérification a échoué.'),
        )
      }
    }

    void verify()
  }, [
    nhost,
    navigate,
    search.code,
    search.refreshToken,
    search.error,
    search.errorDescription,
    search.flow,
    search.returnTo,
  ])

  const title =
    status === 'verifying'
      ? 'Vérification…'
      : status === 'open-android-app'
        ? 'Ouvrir RCoach'
        : 'Échec de vérification'

  const description =
    status === 'verifying'
      ? 'Nous validons votre lien, un instant.'
      : status === 'open-android-app'
        ? 'Finalisez la vérification dans l’application installée.'
        : (error ?? 'Le lien est peut-être expiré.')

  return (
    <AuthMobileShell variant="recovery" title={title} description={description}>
      {status === 'open-android-app' && search.code ? (
        <OpenAndroidVerifyAppPanel code={search.code} flow={search.flow} />
      ) : (
        <div />
      )}
    </AuthMobileShell>
  )
}
