import { createFileRoute, Link, redirect } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { z } from 'zod'

import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { PageHeader } from '@/design-system'
import { createMcpAuthCode } from '@/lib/agent/oauth-client'
import {
  AGENT_SCOPES,
  DEFAULT_PAT_SCOPES,
  SCOPE_LABELS_FR,
  isWriteScope,
  type AgentScope,
} from '@/lib/agent/scopes'
import { requireAuthenticatedUser } from '@/lib/auth/guards'
import { nhost, useAuth } from '@/lib/nhost/AuthProvider'
import { describeActionError } from '@/lib/ui/query-error'

const searchSchema = z.object({
  client_id: z.string().optional(),
  redirect_uri: z.string().min(1),
  state: z.string().optional(),
  scope: z.string().optional(),
  code_challenge: z.string().min(1),
  code_challenge_method: z.string().optional(),
  response_type: z.string().optional(),
})

export const Route = createFileRoute('/oauth/agent/authorize')({
  validateSearch: searchSchema,
  beforeLoad: async ({ location }) => {
    if (!nhost.getUserSession()) {
      throw redirect({
        to: '/auth/login',
        search: {
          returnTo: `${location.pathname}${location.searchStr}`,
        },
      })
    }
    await requireAuthenticatedUser()
  },
  component: AgentOAuthAuthorizePage,
})

function parseScopes(raw: string | undefined): AgentScope[] {
  if (!raw?.trim()) return [...DEFAULT_PAT_SCOPES]
  const parts = raw.split(/[\s+,]+/).filter(Boolean)
  const allowed = new Set<string>(AGENT_SCOPES)
  const out = parts.filter((p): p is AgentScope => allowed.has(p))
  return out.length ? out : [...DEFAULT_PAT_SCOPES]
}

function AgentOAuthAuthorizePage() {
  const search = Route.useSearch()
  const { session } = useAuth()
  const requested = useMemo(() => parseScopes(search.scope), [search.scope])
  const [scopes, setScopes] = useState<AgentScope[]>(requested)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const readScopes = AGENT_SCOPES.filter((s) => !isWriteScope(s))
  const writeScopes = AGENT_SCOPES.filter((s) => isWriteScope(s))

  function toggle(scope: AgentScope) {
    setScopes((current) =>
      current.includes(scope)
        ? current.filter((item) => item !== scope)
        : [...current, scope],
    )
  }

  function deny() {
    const url = new URL(search.redirect_uri)
    url.searchParams.set('error', 'access_denied')
    if (search.state) url.searchParams.set('state', search.state)
    window.location.assign(url.toString())
  }

  async function allow() {
    setBusy(true)
    setError(null)
    try {
      const accessToken = session?.accessToken
      if (!accessToken) throw new Error('Session invalide.')
      if (search.code_challenge_method && search.code_challenge_method !== 'S256') {
        throw new Error('Seul PKCE S256 est supporté.')
      }
      const { code } = await createMcpAuthCode({
        accessToken,
        redirectUri: search.redirect_uri,
        codeChallenge: search.code_challenge,
        scopes,
      })
      const url = new URL(search.redirect_uri)
      url.searchParams.set('code', code)
      if (search.state) url.searchParams.set('state', search.state)
      window.location.assign(url.toString())
    } catch (err) {
      setError(describeActionError(err, 'Autorisation impossible.'))
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col gap-4 p-4 pb-10">
      <PageHeader
        title="Autoriser RCoach"
        description="Un agent IA demande l’accès à votre compte. Vous gardez le contrôle des permissions."
      />

      <Card className="rounded-2xl border-border">
        <CardHeader>
          <CardTitle className="font-display font-black">Permissions</CardTitle>
          <CardDescription>
            Par défaut : lecture seule. Décochez ce dont vous n’avez pas besoin.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <p className="text-sm font-medium">Lecture</p>
            {readScopes.map((scope) => (
              <label key={scope} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={scopes.includes(scope)}
                  onChange={() => toggle(scope)}
                />
                {SCOPE_LABELS_FR[scope]}
              </label>
            ))}
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">Écriture</p>
            {writeScopes.map((scope) => (
              <label key={scope} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={scopes.includes(scope)}
                  onChange={() => toggle(scope)}
                />
                {SCOPE_LABELS_FR[scope]}
              </label>
            ))}
          </div>

          {error ? <p className="text-sm text-destructive">{error}</p> : null}

          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              variant="pill"
              className="flex-1"
              disabled={busy || scopes.length === 0}
              onClick={() => void allow()}
            >
              {busy ? 'Autorisation…' : 'Autoriser'}
            </Button>
            <Button variant="outline" className="flex-1" disabled={busy} onClick={deny}>
              Refuser
            </Button>
          </div>

          <p className="text-xs text-muted-foreground">
            Vous pourrez révoquer cet accès dans{' '}
            <Link to="/app/profile/agents" className="underline">
              Connecteurs agents
            </Link>
            .
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
