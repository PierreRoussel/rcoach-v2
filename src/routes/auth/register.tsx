import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'
import { z } from 'zod'

import { AuthMobileShell } from '@/components/auth/AuthMobileShell'
import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton'
import { RegisterLegalConsentField } from '@/components/auth/RegisterLegalConsentField'
import { PasswordField } from '@/components/auth/PasswordField'
import { SignupCheckEmailPanel } from '@/components/auth/SignupCheckEmailPanel'
import { Button } from '@/components/ui/button'
import { FormField, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { trackFunnelStep } from '@/lib/analytics/funnel'
import { buildEmailVerificationRedirectUrl } from '@/lib/auth/pkce-flow'
import { mapAuthError } from '@/lib/auth/auth-errors'
import { clearAuthSession } from '@/lib/auth/clear-auth-session'
import {
  ensureAuthenticatedProfile,
  redirectIfAuthenticatedWithReturn,
  resolvePostAuthDestination,
} from '@/lib/auth/guards'
import { validateNewPassword } from '@/lib/auth/password-policy'
import { detectUserLocale, storePreferredUserLocale } from '@/lib/i18n/user-locale'
import { recordLegalConsent } from '@/lib/legal/record-legal-consent'
import {
  buildResolutionOAuthMetadata,
  buildResolutionSignupMetadata,
  readResolutionLead,
} from '@/lib/marketing/resolution-lead'
import { useAuth } from '@/lib/nhost/AuthProvider'

export const Route = createFileRoute('/auth/register')({
  beforeLoad: ({ search }) => redirectIfAuthenticatedWithReturn(search.returnTo),
  validateSearch: z.object({
    returnTo: z.string().optional(),
    email: z.string().optional(),
  }),
  component: RegisterPage,
})

function RegisterPage() {
  const { nhost } = useAuth()
  const navigate = useNavigate()
  const search = Route.useSearch()
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState(search.email ?? '')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [awaitingEmailVerification, setAwaitingEmailVerification] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [legalConsent, setLegalConsent] = useState(false)

  useEffect(() => trackFunnelStep('first_open'), [])

  const validation = useMemo(() => validateNewPassword(password), [password])
  const canSubmit =
    validation.isValid && legalConsent && !isSubmitting && !awaitingEmailVerification

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)

    if (!validation.isValid) {
      setError('Le mot de passe ne respecte pas les critères requis.')
      return
    }

    if (!legalConsent) {
      setError('Vous devez accepter les CGU et la politique de confidentialité.')
      return
    }

    setIsSubmitting(true)
    trackFunnelStep('auth_started')

    try {
      const signupLocale = detectUserLocale()
      storePreferredUserLocale(signupLocale)
      await clearAuthSession(nhost)
      // No PKCE on email signup: the verify link carries a refreshToken and works from
      // any browser / mail WebView (PKCE would require the same storage as signup).
      const response = await nhost.auth.signUpEmailPassword({
        email,
        password,
        options: {
          displayName: displayName || email.split('@')[0],
          locale: signupLocale,
          // Attribution des campagnes /objectif/* (simulation + UTM), si l'inscription en vient.
          metadata: buildResolutionSignupMetadata(readResolutionLead()),
          redirectTo: buildEmailVerificationRedirectUrl('signup', search.returnTo),
        },
      })

      if (response.status !== 200) {
        await clearAuthSession(nhost)
        setError(
          mapAuthError(
            response.body,
            "Impossible de créer le compte. L'email est peut-être déjà utilisé.",
          ),
        )
        return
      }

      if (response.body.session != null) {
        await ensureAuthenticatedProfile()
        await recordLegalConsent(nhost)
        await navigate({ to: await resolvePostAuthDestination(search.returnTo) })
        return
      }

      setAwaitingEmailVerification(true)
    } catch (error) {
      await clearAuthSession(nhost)
      setError(
        mapAuthError(error, 'Inscription impossible. Réessayez plus tard.'),
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  if (awaitingEmailVerification) {
    return (
      <AuthMobileShell
        variant="register"
        title="Presque terminé"
        description="Validez votre adresse pour activer le compte."
        footer={
          <p className="text-center text-sm text-text2">
            Mauvaise adresse ?{' '}
            <button
              type="button"
              className="font-semibold text-brand-accent"
              onClick={() => {
                setAwaitingEmailVerification(false)
                setError(null)
              }}
            >
              Modifier l’inscription
            </button>
          </p>
        }
      >
        <SignupCheckEmailPanel email={email} />
      </AuthMobileShell>
    )
  }

  return (
    <AuthMobileShell
      variant="register"
      footer={
        <p className="text-center text-sm text-text2">
          Déjà un compte ?{' '}
          <Link
            className="font-semibold text-brand-accent no-underline"
            to="/auth/login"
            search={search.returnTo ? { returnTo: search.returnTo } : undefined}
          >
            Se connecter
          </Link>
        </p>
      }
    >
      <GoogleSignInButton
        returnTo={search.returnTo}
        getMetadata={() => buildResolutionOAuthMetadata(readResolutionLead())}
      />
      <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
        <FormField>
          <Label htmlFor="displayName" className="text-[13px] font-semibold">
            Prénom
          </Label>
          <Input
            id="displayName"
            autoComplete="given-name"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
          />
        </FormField>
        <FormField>
          <Label htmlFor="email" className="text-[13px] font-semibold">
            Email
          </Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </FormField>
        <div className="space-y-1.5">
          <PasswordField
            id="password"
            label="Mot de passe"
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
            required
            minLength={8}
          />
          <p className="text-xs text-text2">8 caractères minimum.</p>
        </div>

        <RegisterLegalConsentField checked={legalConsent} onCheckedChange={setLegalConsent} />

        {error ? <FormMessage>{error}</FormMessage> : null}
        <Button variant="pill" type="submit" disabled={!canSubmit}>
          {isSubmitting ? 'Création…' : 'Créer mon compte'}
        </Button>
      </form>
    </AuthMobileShell>
  )
}
