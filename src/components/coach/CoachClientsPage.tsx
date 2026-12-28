import { Link } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import {
  ClipboardCheck,
  ChevronRight,
  Archive,
  ArchiveRestore,
  Mail,
  Search,
  Send,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react'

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
import { UserAvatar } from '@/components/profile/UserAvatar'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { PendingInviteCodeClaim } from '@/components/coach/PendingInviteCodeClaim'
import { CoachPageTitle } from '@/components/coach/CoachPageTitle'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { ListSkeleton, PageHeader, Pill, QueryErrorState } from '@/design-system'
import { coachDataSharingLabel } from '@/lib/coach/data-sharing'
import {
  useCoachClients,
  useDeleteCoachClient,
  useInviteCoachClient,
  useResendCoachInvite,
  useUpdateCoachClientStatus,
} from '@/hooks/useCoach'
import {
  CLIENT_SEARCH_MIN_COUNT,
  COACH_CLIENT_STATUS_LABELS,
  countArchivedClients,
  filterClientsByArchive,
  filterClientsByQuery,
  findLiveClientByEmail,
  isDuplicateInviteError,
  isValidInviteEmail,
  restoreInviteMessage,
} from '@/lib/coach/client-invitations'
import type { CoachClient } from '@/lib/graphql/operations'
import { useCoachEvents, useMarkCoachEventsRead } from '@/hooks/useCoachEvents'
import { coachEventBadgeLabel } from '@/lib/coach/coach-events'
import { useMyProfile } from '@/hooks/useProfile'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { cn } from '@/lib/utils'
import { countLabel } from '@/lib/i18n/plural'
import { CoachHelpLink } from '@/components/help/CoachHelpLink'
import { describeActionError } from '@/lib/ui/query-error'

type PendingAction = {
  kind: 'cancel' | 'delete' | 'archive'
  client: CoachClient
}

const PENDING_ACTION_COPY: Record<
  PendingAction['kind'],
  { title: (name: string) => string; description: (name: string) => string; confirm: string }
> = {
  cancel: {
    title: () => "Annuler l'invitation ?",
    description: (name) =>
      `L'invitation de ${name} sera retirée. Vous pourrez l'inviter à nouveau plus tard.`,
    confirm: "Annuler l'invitation",
  },
  delete: {
    title: () => 'Supprimer ce client ?',
    description: (name) =>
      `La relation avec ${name} sera supprimée définitivement. Ses séances et programmes ne sont pas effacés.`,
    confirm: 'Supprimer',
  },
  archive: {
    title: (name) => `Archiver ${name} ?`,
    description: () =>
      'Vous n’aurez plus accès à ses séances et son programme en cours sera clôturé. Vous pourrez le réinviter depuis la liste des clients.',
    confirm: 'Archiver',
  },
}

function clientLabel(client: CoachClient): string {
  return client.athlete?.display_name ?? client.invited_email ?? 'Client'
}

function formatDate(value: string | null | undefined): string | null {
  if (!value) return null
  return new Date(value).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
  })
}

function focusInviteEmail() {
  document.getElementById('clientEmail')?.focus()
}

/** Page « Clients » de l'espace coach (P2-12 : sortie du fichier de route). */
export function CoachClientsPage() {
  const { user } = useAuth()
  const { data: profile } = useMyProfile()
  const { data: clients, isLoading, error, refetch } = useCoachClients()
  const { byAthlete: coachEvents } = useCoachEvents()
  const markEventsRead = useMarkCoachEventsRead()
  const inviteClient = useInviteCoachClient()
  const resendInvite = useResendCoachInvite()
  const updateStatus = useUpdateCoachClientStatus()
  const deleteClient = useDeleteCoachClient()
  const [email, setEmail] = useState('')
  const [showArchived, setShowArchived] = useState(false)
  const [clientQuery, setClientQuery] = useState('')
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [listMessage, setListMessage] = useState<{
    variant: 'success' | 'error'
    text: string
  } | null>(null)
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null)

  const allClients = useMemo(() => clients ?? [], [clients])
  // Un archivé avec une notification non lue (« A quitté le suivi ») reste visible
  // jusqu'à ce que le coach la marque comme lue.
  const archiveFiltered = useMemo(
    () =>
      filterClientsByArchive(allClients, showArchived, (client) =>
        Boolean(client.athlete_id && coachEvents.get(client.athlete_id)?.unread),
      ),
    [allClients, showArchived, coachEvents],
  )
  const visibleClients = useMemo(
    () => filterClientsByQuery(archiveFiltered, clientQuery),
    [archiveFiltered, clientQuery],
  )
  const showClientSearch = allClients.length >= CLIENT_SEARCH_MIN_COUNT
  const archivedCount = countArchivedClients(allClients)
  // La liste passe devant l'invitation dès qu'il y a quelqu'un à suivre.
  const hasActiveClient = allClients.some((client) => client.status === 'active')
  const duplicate = email.trim() ? findLiveClientByEmail(allClients, email) : null

  async function handleInvite() {
    setSuccessMessage(null)
    setFormError(null)
    if (!email.trim()) {
      setFormError('Indiquez une adresse email.')
      return
    }
    if (!isValidInviteEmail(email)) {
      setFormError("Cette adresse email n'est pas valide.")
      return
    }
    if (duplicate) {
      setFormError(
        duplicate.status === 'pending'
          ? 'Ce client est déjà invité. Utilisez « Renvoyer » dans la liste.'
          : 'Ce client est déjà dans votre liste.',
      )
      return
    }

    try {
      const result = await inviteClient.mutateAsync(email)
      setEmail('')
      if (result.email.sent) {
        setSuccessMessage(`Invitation envoyée à ${result.client.invited_email}.`)
      } else {
        setFormError(
          `Invitation enregistrée, mais l'email n'est pas parti : ${result.email.error}`,
        )
      }
    } catch (inviteError) {
      setFormError(
        isDuplicateInviteError(inviteError)
          ? 'Ce client est déjà invité. Utilisez « Renvoyer » dans la liste.'
          : describeActionError(inviteError, "Impossible d'inviter ce client."),
      )
    }
  }

  async function handleResend(duplicateClient: CoachClient) {
    setListMessage(null)
    setFormError(null)
    try {
      await resendInvite.mutateAsync(duplicateClient.id)
      setListMessage({
        variant: 'success',
        text: `Invitation renvoyée à ${duplicateClient.invited_email}.`,
      })
      if (duplicate?.id === duplicateClient.id) setEmail('')
    } catch (resendError) {
      setListMessage({
        variant: 'error',
        text:
          describeActionError(resendError, "L'invitation n'a pas pu être renvoyée."),
      })
    }
  }

  function handleMarkEventsRead(client: CoachClient) {
    if (!client.athlete_id) return
    setListMessage(null)
    markEventsRead.mutate(client.athlete_id, {
      onSuccess: () =>
        setListMessage({ variant: 'success', text: `Notification de ${clientLabel(client)} marquée comme lue.` }),
      onError: (markError) =>
        setListMessage({
          variant: 'error',
          text: describeActionError(markError, "La notification n'a pas pu être marquée comme lue."),
        }),
    })
  }

  async function handleStatus(
    client: CoachClient,
    status: CoachClient['status'],
  ): Promise<boolean> {
    setListMessage(null)
    try {
      await updateStatus.mutateAsync({ id: client.id, status })
      if (status === 'pending' && client.status === 'archived') {
        // P1-14 : « Restaurer » renvoie l'invitation (cooldown appliqué côté serveur).
        const email = await resendInvite
          .mutateAsync(client.id)
          .then(() => ({ sent: true as const }))
          .catch((resendError: unknown) => ({
            sent: false as const,
            error: describeActionError(resendError, 'envoi impossible'),
          }))
        setListMessage(restoreInviteMessage(client.invited_email, email))
      }
      return true
    } catch (statusError) {
      setListMessage({
        variant: 'error',
        text: isDuplicateInviteError(statusError)
          ? 'Une autre relation existe déjà avec cette adresse. Supprimez-la ou archivez-la d’abord.'
          : describeActionError(statusError, 'Modification impossible.'),
      })
      return false
    }
  }

  async function confirmPendingAction() {
    if (!pendingAction) return
    const { client } = pendingAction
    setPendingAction(null)
    setListMessage(null)
    if (pendingAction.kind === 'archive') {
      if (await handleStatus(client, 'archived')) {
        setListMessage({
          variant: 'success',
          text: `${clientLabel(client)} archivé. Retrouvez-le avec « Afficher les archivés ».`,
        })
      }
      return
    }
    try {
      await deleteClient.mutateAsync(client.id)
      setListMessage({
        variant: 'success',
        text:
          pendingAction.kind === 'cancel'
            ? `Invitation de ${clientLabel(client)} annulée.`
            : `${clientLabel(client)} supprimé.`,
      })
    } catch (deleteError) {
      setListMessage({
        variant: 'error',
        text:
          describeActionError(deleteError, 'Suppression impossible.'),
      })
    }
  }

  const pendingCopy = pendingAction ? PENDING_ACTION_COPY[pendingAction.kind] : null
  const pendingName = pendingAction ? clientLabel(pendingAction.client) : ''

  const inviteCard = (
    <Card className="rounded-2xl border-0">
      <CardHeader>
        <CardTitle className="font-display font-black">
          Inviter un client
        </CardTitle>
        <CardDescription>
          L'athlète reçoit un email pour créer son compte avec cette adresse.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-3"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            void handleInvite()
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="clientEmail">Email</Label>
            <Input
              id="clientEmail"
              type="email"
              inputMode="email"
              autoComplete="email"
              enterKeyHint="send"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="prenom.nom@exemple.fr"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
          {duplicate ? (
            <div
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface2 p-3 text-sm"
              data-testid="invite-duplicate"
            >
              <span>
                {duplicate.status === 'pending'
                  ? 'Ce client est déjà invité.'
                  : 'Ce client est déjà dans votre liste.'}
              </span>
              {duplicate.status === 'pending' ? (
                <Button
                  type="button"
                  size="sm"
                  variant="soft"
                  disabled={resendInvite.isPending}
                  onClick={() => void handleResend(duplicate)}
                >
                  <Send className="size-4" />
                  Renvoyer l'invitation
                </Button>
              ) : null}
            </div>
          ) : null}
          <Button
            type="submit"
            variant="pill"
            disabled={inviteClient.isPending || Boolean(duplicate)}
          >
            {inviteClient.isPending ? 'Envoi…' : 'Inviter'}
          </Button>
          {successMessage ? (
            <FeedbackMessage variant="success">{successMessage}</FeedbackMessage>
          ) : null}
          {formError ? <FeedbackMessage variant="error">{formError}</FeedbackMessage> : null}
        </form>
      </CardContent>
    </Card>
  )

  return (
    <div className="space-y-4">
      <CoachPageTitle title={'Clients'} />
      <PageHeader
        eyebrow="Coach"
        title="Clients"
        titleAction={<CoachHelpLink slug="inviter-clients" label="inviter et gérer ses clients" />}
        description="Invitez des athlètes et suivez le statut de la relation coach-client."
      />
      {/* La barre du bas mobile n'a pas d'onglet « Bilans » : accès depuis Clients. */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button variant="tonal" className="w-full sm:w-auto" asChild>
          <Link to="/coach/reviews" data-testid="coach-clients-weekly-reviews-link">
            <ClipboardCheck className="size-4" aria-hidden />
            Bilans de la semaine
          </Link>
        </Button>
        {hasActiveClient ? (
          <Button type="button" variant="tonal" className="w-full sm:w-auto" onClick={focusInviteEmail}>
            <UserPlus className="size-4" aria-hidden />
            Inviter un client
          </Button>
        ) : null}
      </div>

      {hasActiveClient ? null : inviteCard}

      <Card className="rounded-2xl border-0">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
          <div className="space-y-1.5">
            <CardTitle className="font-display font-black">Liste</CardTitle>
            <CardDescription>
              {countLabel(visibleClients.length, 'relation')} coach-client
              {!showArchived && archivedCount > 0
                ? `, ${countLabel(archivedCount, 'archivée masquée', 'archivées masquées')}`
                : ''}
              .
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Switch
              id="showArchived"
              checked={showArchived}
              onCheckedChange={setShowArchived}
            />
            <Label htmlFor="showArchived" className="text-sm">
              Afficher les archivés
            </Label>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {showClientSearch ? (
            <label className="relative block sm:max-w-sm">
              <span className="sr-only">Rechercher un client</span>
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-text3"
                aria-hidden
              />
              <Input
                type="search"
                value={clientQuery}
                onChange={(event) => setClientQuery(event.target.value)}
                placeholder="Nom ou email…"
                className="h-11 pl-10"
              />
            </label>
          ) : null}
          {listMessage ? (
            <FeedbackMessage variant={listMessage.variant}>
              {listMessage.text}
            </FeedbackMessage>
          ) : null}
          {isLoading ? (
            <ListSkeleton rows={3} variant="rows" label="Chargement des clients" />
          ) : null}
          {error ? (
            <QueryErrorState
              error={error}
              onRetry={() => void refetch()}
              fallbackMessage="Impossible de charger vos clients."
              className="bg-surface2"
            />
          ) : null}
          {!isLoading && !error && clientQuery.trim() && archiveFiltered.length > 0 && visibleClients.length === 0 ? (
            <p className="text-sm text-text2">
              Aucun client ne correspond à « {clientQuery.trim()} ».
            </p>
          ) : null}
          {!isLoading && !error && archiveFiltered.length === 0 ? (
            <ClientsEmptyState
              allArchived={!showArchived && archivedCount > 0}
              onShowArchived={() => setShowArchived(true)}
            />
          ) : null}
          {user?.id && !clientQuery.trim() ? (
            <Link
              to="/coach/clients/$athleteId"
              params={{ athleteId: user.id }}
              className="flex min-h-14 items-center gap-3 rounded-xl bg-surface2 p-3 transition-colors hover:bg-muted focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus"
              data-testid="coach-self-row"
            >
              <UserAvatar
                displayName={profile?.display_name ?? 'Moi-même'}
                avatarUrl={profile?.avatar_url}
                size="md"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-display font-bold">
                  {profile?.display_name || 'Moi-même'}
                </span>
                <span className="block text-xs text-text2">Mon profil sportif</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-text3" aria-hidden />
            </Link>
          ) : null}
          {visibleClients.map((client) => {
            const recordId = client.status === 'active' ? client.athlete_id : null
            const invitedOn = formatDate(client.last_invited_at)
            const eventLabel = client.athlete_id
              ? coachEventBadgeLabel(coachEvents.get(client.athlete_id))
              : null
            return (
              <div
                key={client.id}
                data-testid="coach-client-row"
                className={cn(
                  'relative flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface2 p-3',
                  recordId && 'transition-colors hover:bg-muted',
                )}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <UserAvatar displayName={clientLabel(client)} size="md" />
                  <div className="min-w-0 space-y-1">
                  {recordId ? (
                    // Lien étendu à toute la ligne ; les autres actions passent au-dessus (z-10).
                    <Link
                      to="/coach/clients/$athleteId"
                      params={{ athleteId: recordId }}
                      className="font-display font-bold outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-3 focus-visible:after:outline-offset-3 focus-visible:after:outline-focus"
                      data-testid="coach-client-detail-link"
                    >
                      {clientLabel(client)}
                    </Link>
                  ) : (
                    <p className="font-display font-bold">{clientLabel(client)}</p>
                  )}
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Mail className="size-3" aria-hidden />
                    {client.invited_email ?? '—'}
                    {client.status === 'pending' && invitedOn
                      ? ` · email envoyé le ${invitedOn}`
                      : ''}
                  </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 [&_a]:relative [&_a]:z-10 [&_button]:relative [&_button]:z-10">
                  {coachDataSharingLabel(client) ? (
                    <span data-testid="coach-client-sharing">
                      <Pill tone="default">{coachDataSharingLabel(client)}</Pill>
                    </span>
                  ) : null}
                  {eventLabel && client.athlete_id ? (
                    <span data-testid="coach-client-event-badge" className="inline-flex">
                      {client.status === 'active' ? (
                        // Ouvrir la fiche marque les notifications comme lues.
                        <Link
                          to="/coach/clients/$athleteId"
                          params={{ athleteId: client.athlete_id }}
                          aria-label={`${eventLabel} : ouvrir la fiche`}
                          className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <Pill tone="solid-accent">{eventLabel}</Pill>
                        </Link>
                      ) : (
                        // Fiche fermée (client parti ou archivé) : la notification se lit ici.
                        <button
                          type="button"
                          aria-label={`${eventLabel} : marquer comme lu`}
                          title="Marquer comme lu"
                          disabled={markEventsRead.isPending}
                          onClick={() => handleMarkEventsRead(client)}
                          className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                        >
                          <Pill tone="solid-accent">
                            {eventLabel}
                            <X className="size-3" aria-hidden />
                          </Pill>
                        </button>
                      )}
                    </span>
                  ) : null}
                  <Pill
                    tone={
                      client.status === 'active'
                        ? 'primary'
                        : client.status === 'pending'
                          ? 'accent'
                          : 'default'
                    }
                  >
                    {COACH_CLIENT_STATUS_LABELS[client.status]}
                  </Pill>
                  {client.status === 'pending' ? (
                    <>
                      <Button
                        size="sm"
                        variant="soft"
                        disabled={resendInvite.isPending}
                        onClick={() => void handleResend(client)}
                      >
                        <Send className="size-4" />
                        Renvoyer
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label="Annuler l'invitation"
                        onClick={() => setPendingAction({ kind: 'cancel', client })}
                      >
                        <X className="size-4" />
                        Annuler
                      </Button>
                    </>
                  ) : null}
                  {client.status === 'active' ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setPendingAction({ kind: 'archive', client })}
                    >
                      <Archive className="size-4" />
                      Archiver
                    </Button>
                  ) : null}
                  {recordId ? <ChevronRight className="hidden size-4 text-text3 sm:block" aria-hidden /> : null}
                  {client.status === 'archived' ? (
                    <>
                      <Button
                        size="sm"
                        variant="soft"
                        onClick={() =>
                          // Restaurer = ré-inviter : l'athlète doit de nouveau accepter.
                          void handleStatus(client, 'pending')
                        }
                      >
                        <ArchiveRestore className="size-4" />
                        Restaurer
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label="Supprimer définitivement"
                        onClick={() => setPendingAction({ kind: 'delete', client })}
                      >
                        <Trash2 className="size-4" />
                        Supprimer
                      </Button>
                    </>
                  ) : null}
                </div>
                <PendingInviteCodeClaim client={client} />
              </div>
            )
          })}
        </CardContent>
      </Card>

      {hasActiveClient ? inviteCard : null}

      <AlertDialog
        open={pendingAction !== null}
        onOpenChange={(open) => {
          if (!open) setPendingAction(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pendingCopy?.title(pendingName)}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pendingCopy?.description(pendingName)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Retour</AlertDialogCancel>
            <AlertDialogAction onClick={() => void confirmPendingAction()}>
              {pendingCopy?.confirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function ClientsEmptyState({
  allArchived,
  onShowArchived,
}: {
  allArchived: boolean
  onShowArchived: () => void
}) {
  if (allArchived) {
    return (
      <div className="space-y-3 rounded-xl bg-surface2 p-4" data-testid="coach-clients-empty">
        <p className="text-sm text-text2">Tous vos clients sont archivés.</p>
        <Button type="button" variant="tonal" size="sm" onClick={onShowArchived}>
          <ArchiveRestore className="size-4" />
          Afficher les archivés
        </Button>
      </div>
    )
  }
  return (
    <div className="space-y-3 rounded-xl bg-surface2 p-4" data-testid="coach-clients-empty">
      <p className="text-sm text-text2">
        Aucun client pour le moment. Invitez votre premier athlète avec son email : il recevra
        un lien pour rejoindre votre espace. Un code d’invitation s’affiche ensuite dans cette
        liste, à lui transmettre s’il utilise une autre adresse.
      </p>
      <Button
        type="button"
        variant="tonal"
        size="sm"
        onClick={focusInviteEmail}
      >
        <Mail className="size-4" />
        Saisir un email
      </Button>
    </div>
  )
}
