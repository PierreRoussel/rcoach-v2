import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft, Copy, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PageHeader, Pill } from '@/design-system'
import {
  useCreateAgentPat,
  useMyAgentAccessTokens,
  useRevokeAgentPat,
} from '@/hooks/useAgentAccessTokens'
import { resolveMcpUrl } from '@/lib/agent/mcp-url'
import {
  AGENT_SCOPES,
  DEFAULT_PAT_SCOPES,
  SCOPE_LABELS_FR,
  isWriteScope,
  type AgentScope,
} from '@/lib/agent/scopes'

export const Route = createFileRoute('/app/profile/agents')({
  component: AgentConnectorsPage,
})

function AgentConnectorsPage() {
  const { data: tokens, isLoading, error } = useMyAgentAccessTokens()
  const createPat = useCreateAgentPat()
  const revokePat = useRevokeAgentPat()

  const [label, setLabel] = useState('Claude / ChatGPT')
  const [scopes, setScopes] = useState<AgentScope[]>([...DEFAULT_PAT_SCOPES])
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [createdSecret, setCreatedSecret] = useState<string | null>(null)
  const [copyOk, setCopyOk] = useState(false)
  const [revokeId, setRevokeId] = useState<string | null>(null)

  const readScopes = useMemo(
    () => AGENT_SCOPES.filter((scope) => !isWriteScope(scope)),
    [],
  )
  const writeScopes = useMemo(
    () => AGENT_SCOPES.filter((scope) => isWriteScope(scope)),
    [],
  )

  function toggleScope(scope: AgentScope) {
    setScopes((current) =>
      current.includes(scope)
        ? current.filter((item) => item !== scope)
        : [...current, scope],
    )
  }

  async function onCreate() {
    setCreatedSecret(null)
    setCopyOk(false)
    const result = await createPat.mutateAsync({ label, scopes })
    setCreatedSecret(result.token)
  }

  async function onCopy() {
    if (!createdSecret) return
    await navigator.clipboard.writeText(createdSecret)
    setCopyOk(true)
  }

  return (
    <div className="space-y-4 pb-8">
      <div className="flex items-start gap-3">
        <Button
          variant="outline"
          size="icon"
          className="size-9 shrink-0 rounded-full border-border/70 bg-card shadow-sm"
          asChild
        >
          <Link to="/app/profile/settings" aria-label="Retour à la configuration">
            <ArrowLeft className="size-5" />
          </Link>
        </Button>
        <PageHeader
          title="Connecteurs agents"
          description="Autorisez Claude, ChatGPT ou Gemini à lire et écrire vos données — uniquement les vôtres."
        />
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Chargement...</p>
      ) : null}
      {error ? (
        <p className="text-sm text-destructive">
          {error instanceof Error ? error.message : 'Erreur de chargement'}
        </p>
      ) : null}

      <Card className="rounded-2xl border-border">
        <CardHeader>
          <CardTitle className="font-display font-black">Jetons actifs</CardTitle>
          <CardDescription>
            Révoquez immédiatement un connecteur compromis ou inutilisé.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {!tokens?.length ? (
            <p className="text-sm text-muted-foreground">
              Aucun connecteur pour l’instant. Créez un jeton ci-dessous.
            </p>
          ) : (
            tokens.map((token) => (
              <div
                key={token.id}
                className="flex flex-col gap-2 rounded-xl border border-border p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{token.label}</p>
                    <p className="text-xs text-muted-foreground">
                      {token.token_prefix}… · créé{' '}
                      {new Date(token.created_at).toLocaleDateString('fr-FR')}
                      {token.last_used_at
                        ? ` · utilisé ${new Date(token.last_used_at).toLocaleString('fr-FR')}`
                        : ''}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="icon"
                    className="size-8"
                    aria-label="Révoquer"
                    onClick={() => setRevokeId(token.id)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {token.scopes.map((scope) => (
                    <Pill key={scope} tone="primary">
                      {SCOPE_LABELS_FR[scope as AgentScope] ?? scope}
                    </Pill>
                  ))}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card className="rounded-2xl border-border">
        <CardHeader>
          <CardTitle className="font-display font-black">Créer un jeton (PAT)</CardTitle>
          <CardDescription>
            Par défaut : lecture seule. Les écritures sont optionnelles.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="pat-label">Libellé</Label>
            <Input
              id="pat-label"
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              placeholder="Ex. Claude bureau"
            />
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium">Lectures</p>
            <div className="space-y-2">
              {readScopes.map((scope) => (
                <label key={scope} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={scopes.includes(scope)}
                    onChange={() => toggleScope(scope)}
                  />
                  {SCOPE_LABELS_FR[scope]}
                </label>
              ))}
            </div>
          </div>

          <Button
            type="button"
            variant="soft"
            onClick={() => setShowAdvanced((value) => !value)}
          >
            {showAdvanced
              ? 'Masquer les permissions avancées'
              : 'Permissions avancées (écriture)'}
          </Button>

          {showAdvanced ? (
            <div className="space-y-2">
              {writeScopes.map((scope) => (
                <label key={scope} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={scopes.includes(scope)}
                    onChange={() => toggleScope(scope)}
                  />
                  {SCOPE_LABELS_FR[scope]}
                </label>
              ))}
            </div>
          ) : null}

          {createdSecret ? (
            <div className="space-y-2 rounded-xl border border-primary/30 bg-soft-primary p-3">
              <p className="text-sm font-medium">Jeton créé — copiez-le maintenant</p>
              <code className="block break-all text-xs">{createdSecret}</code>
              <Button type="button" variant="pill" onClick={() => void onCopy()}>
                <Copy className="mr-2 size-4" />
                {copyOk ? 'Copié' : 'Copier le secret'}
              </Button>
            </div>
          ) : null}

          {createPat.isError ? (
            <p className="text-sm text-destructive">
              {createPat.error instanceof Error
                ? createPat.error.message
                : 'Création impossible'}
            </p>
          ) : null}

          <Button
            variant="pill"
            className="w-full"
            disabled={createPat.isPending || scopes.length === 0}
            onClick={() => void onCreate()}
          >
            {createPat.isPending ? 'Création…' : 'Créer le jeton'}
          </Button>
        </CardContent>
      </Card>

      <Card className="rounded-2xl border-border">
        <CardHeader>
          <CardTitle className="font-display font-black">URL MCP (recommandé)</CardTitle>
          <CardDescription>
            Dans Claude, ChatGPT ou Cursor : ajoutez un serveur MCP distant et collez
            cette URL. Connexion via login RCoach (OAuth) — pas besoin de jeton manuel.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <code className="block break-all rounded-lg border border-border bg-muted/40 p-3 text-xs">
            {resolveMcpUrl()}
          </code>
          <Button
            type="button"
            variant="pill"
            onClick={() => {
              void navigator.clipboard.writeText(resolveMcpUrl()).then(() => {
                setCopyOk(true)
              })
            }}
          >
            <Copy className="mr-2 size-4" />
            Copier l&apos;URL MCP
          </Button>
          <p className="text-xs text-muted-foreground">
            Les jetons PAT ci-dessous restent disponibles pour le debug technique
            uniquement.
          </p>
        </CardContent>
      </Card>

      <AlertDialog
        open={Boolean(revokeId)}
        onOpenChange={(open) => {
          if (!open) setRevokeId(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Révoquer ce jeton ?</AlertDialogTitle>
            <AlertDialogDescription>
              Action irréversible. L’agent perdra immédiatement l’accès à vos données.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!revokeId) return
                void revokePat.mutateAsync(revokeId).then(() => setRevokeId(null))
              }}
            >
              Révoquer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
