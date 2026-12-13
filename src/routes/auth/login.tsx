import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { z } from 'zod'

import { AuthMobileShell } from '@/components/auth/AuthMobileShell'
import { SocialSignInButtons } from '@/components/auth/SocialSignInButtons'
import { PasswordField } from '@/components/auth/PasswordField'
import { Button } from '@/components/ui/button'
import { FormField, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { resolveSafePostAuthReturnPath } from '@/lib/auth/post-auth-redirect'
import {
  ensureAuthenticatedProfile,
  redirectIfAuthenticatedWithReturn,
  resolveDefaultAuthenticatedPath,
} from '@/lib/auth/guards'
import { mapAuthError } from '@/lib/auth/auth-errors'
import { useAuth } from '@/lib/nhost/AuthProvider'

export const Route = createFileRoute('/auth/login')({
  beforeLoad: ({ search }) => redirectIfAuthenticatedWithReturn(search.returnTo),
  validateSearch: z.object({
    passwordUpdated: z.string().optional(),
    returnTo: z.string().optional(),
  }),
  component: LoginPage,
})

function LoginPage() {
  const { nhost } = useAuth()
  const navigate = useNavigate()
  const search = Route.useSearch()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    setIsSubmitting(true)

    try {
      const response = await nhost.auth.signInEmailPassword({ email, password })

      if (response.status !== 200 || response.body.session == null) {
        setError(
          mapAuthError(
            response.body,
            'Email ou mot de passe incorrect.',
          ),
        )
        return
      }

      await ensureAuthenticatedProfile()
      const destination = resolveSafePostAuthReturnPath(
        search.returnTo,
        await resolveDefaultAuthenticatedPath(),
      )
      await navigate({ to: destination })
    } catch (error) {
      setError(mapAuthError(error, 'Connexion impossible. Vérifiez vos identifiants.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthMobileShell
      variant="login"
      footer={
        <p className="text-center text-sm text-text2">
          Pas de compte ?{' '}
          <Link
            className="font-semibold text-brand-accent no-underline"
            to="/auth/register"
            search={search.returnTo ? { returnTo: search.returnTo } : undefined}
          >
            Créer un compte
          </Link>
        </p>
      }
    >
      <SocialSignInButtons />
      <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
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

        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <Label htmlFor="password" className="text-[13px] font-semibold">
              Mot de passe
            </Label>
            <Link
              to="/auth/forgot-password"
              className="text-[13px] font-semibold text-brand-accent no-underline"
            >
              Mot de passe oublié ?
            </Link>
          </div>
          <PasswordField
            id="password"
            label=""
            value={password}
            onChange={setPassword}
            autoComplete="current-password"
            required
            className="space-y-0 [&>label]:sr-only"
          />
        </div>

        {error ? <FormMessage>{error}</FormMessage> : null}
        {search.passwordUpdated ? (
          <p className="text-sm text-foreground">
            Mot de passe mis à jour. Reconnectez-vous avec votre nouveau mot de passe.
          </p>
        ) : null}

        <Button variant="pill" type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Connexion...' : 'Se connecter'}
        </Button>
      </form>
    </AuthMobileShell>
  )
}
