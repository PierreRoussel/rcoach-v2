import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { Check, Copy, Loader2, Share2, UserMinus, UserPlus } from 'lucide-react'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'

import { AthleteGreetingHeader } from '@/components/app/AthleteGreetingHeader'
import { SwipeableTabPanels } from '@/components/sessions/SwipeableTabPanels'
import { ClaimCoachInviteCard } from '@/components/profile/ClaimCoachInviteCard'
import { MyCoachCard } from '@/components/profile/MyCoachCard'
import { UserAvatar } from '@/components/profile/UserAvatar'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { FriendMotivationSendButton } from '@/components/social/FriendMotivationSendButton'
import { MotivationPickerDialog } from '@/components/social/MotivationPickerDialog'
import { FriendsSection } from '@/components/social/FriendsSection'
import { SocialFeed } from '@/components/social/feed/SocialFeed'
import {
  useFriendships,
  useInviteFriend,
  useRemoveFriend,
  useResendFriendInvite,
  useSentMotivations,
} from '@/hooks/useFriends'
import { useMyProfile } from '@/hooks/useProfile'
import { SOCIAL_TABS, parseSocialTab, type SocialTab } from '@/lib/app/main-nav'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { isValidFriendCode, normalizeFriendCode } from '@/lib/social/friend-code'
import {
  describeInviteEmailResult,
  getFriendProfile,
  getPendingInvitationLabel,
} from '@/lib/social/friend-utils'
import { getSentMotivationDisplay } from '@/lib/social/sent-motivation'
import { canShareText, shareFriendCode } from '@/lib/social/share-friend-code'
import { requestConfirm } from '@/lib/ui/confirm-store'
import { describeActionError } from '@/lib/ui/query-error'

export const Route = createFileRoute('/app/friends/')({
  validateSearch: (search: Record<string, unknown>): { tab?: SocialTab } =>
    parseSocialTab(search.tab) === 'cercle' ? { tab: 'cercle' } : {},
  component: FriendsPage,
})

function FriendsPage() {
  const tab = parseSocialTab(Route.useSearch().tab)
  const navigate = useNavigate({ from: Route.fullPath })
  const { user } = useAuth()
  const userId = user?.id ?? ''
  const { data: profile } = useMyProfile()
  const friendshipsQuery = useFriendships()
  const inviteFriend = useInviteFriend()
  const removeFriend = useRemoveFriend()
  const resendInvite = useResendFriendInvite()
  const { data: sentMotivations = [] } = useSentMotivations()

  const [inviteMode, setInviteMode] = useState<'email' | 'code'>('email')
  const [email, setEmail] = useState('')
  const [friendCode, setFriendCode] = useState('')
  const [inviteFeedback, setInviteFeedback] = useState<{
    variant: 'success' | 'info'
    message: string
  } | null>(null)
  const [inviteError, setInviteError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [canShare] = useState(canShareText)
  const inviteInputRef = useRef<HTMLInputElement | null>(null)
  const pendingInviteFocusRef = useRef(false)

  useEffect(() => {
    if (tab !== 'cercle' || !pendingInviteFocusRef.current) return
    pendingInviteFocusRef.current = false
    const input = inviteInputRef.current
    if (!input) return
    // Le carrousel glisse encore : un défilement automatique au focus le décalerait.
    input.focus({ preventScroll: true })
    const { top, height } = input.getBoundingClientRect()
    window.scrollBy({ top: top + height / 2 - window.innerHeight / 2 })
  }, [tab])
  const [motivationTarget, setMotivationTarget] = useState<{
    id: string
    name: string
  } | null>(null)

  const friendships = useMemo(() => friendshipsQuery.data ?? [], [friendshipsQuery.data])

  const pendingOutgoing = useMemo(
    () =>
      friendships.filter(
        (friendship) =>
          friendship.status === 'pending' && friendship.requester_id === userId,
      ),
    [friendships, userId],
  )

  const acceptedFriends = useMemo(
    () =>
      friendships
        .filter((friendship) => friendship.status === 'accepted')
        .map((friendship) => ({
          friendship,
          friend: getFriendProfile(friendship, userId),
        }))
        .filter(
          (
            item,
          ): item is typeof item & {
            friend: NonNullable<typeof item.friend>
          } => Boolean(item.friend),
        ),
    [friendships, userId],
  )

  async function handleCopyCode() {
    if (!profile?.friend_code) {
      return
    }

    try {
      await navigator.clipboard.writeText(profile.friend_code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error('Copie impossible. Sélectionnez le code pour le copier.')
    }
  }

  async function handleShareCode() {
    if (!profile?.friend_code) {
      return
    }

    try {
      const outcome = await shareFriendCode(profile.friend_code)
      if (outcome === 'unsupported') {
        await handleCopyCode()
      }
    } catch {
      toast.error('Partage impossible pour le moment.')
    }
  }

  async function handleRemoveFriend(friendshipId: string, name: string) {
    const confirmed = await requestConfirm({
      title: `Retirer ${name} ?`,
      description:
        'Vous ne verrez plus ses séances et il ne verra plus les vôtres. Une nouvelle invitation sera nécessaire pour vous reconnecter.',
      confirmLabel: 'Retirer',
      destructive: true,
    })
    if (!confirmed) {
      return
    }

    try {
      await removeFriend.mutateAsync(friendshipId)
      toast(`${name} a été retiré de vos amis.`)
    } catch {
      toast.error('Impossible de retirer cet ami. Réessayez.')
    }
  }

  async function handleCancelInvitation(friendshipId: string, label: string) {
    const confirmed = await requestConfirm({
      title: 'Annuler l’invitation ?',
      description: `${label} ne pourra plus l’accepter. Vous pourrez l’inviter à nouveau plus tard.`,
      confirmLabel: 'Annuler l’invitation',
      cancelLabel: 'Garder',
      destructive: true,
    })
    if (!confirmed) {
      return
    }

    try {
      await removeFriend.mutateAsync(friendshipId)
      toast('Invitation annulée.')
    } catch {
      toast.error('Impossible d’annuler l’invitation. Réessayez.')
    }
  }

  async function handleResendInvitation(friendshipId: string, to: string) {
    const result = await resendInvite.mutateAsync(friendshipId)
    if (result.sent) {
      toast(describeInviteEmailResult(to, result))
    } else {
      toast.error(result.reason ?? 'L’email n’a pas pu partir. Réessayez plus tard.')
    }
  }

  function selectTab(value: SocialTab) {
    void navigate({
      search: value === 'cercle' ? { tab: 'cercle' } : {},
      replace: true,
      viewTransition: false,
      // Le carrousel remonte lui-même en haut ; le routeur annulerait le défilement vers le
      // champ d'invitation.
      resetScroll: false,
    })
  }

  function focusInviteField() {
    inviteInputRef.current?.focus()
  }

  /** Depuis le fil vide : onglet « Mon cercle », champ d'invitation prêt à la saisie. */
  function openFriendInvite() {
    selectTab('cercle')
    pendingInviteFocusRef.current = true
  }

  async function handleInvite() {
    setInviteFeedback(null)
    setInviteError(null)

    try {
      if (inviteMode === 'code') {
        const normalized = normalizeFriendCode(friendCode)
        if (!isValidFriendCode(normalized)) {
          throw new Error('Format attendu : RCOACH-XXXXXX')
        }
        await inviteFriend.mutateAsync({ friendCode: normalized })
        setFriendCode('')
        setInviteFeedback({ variant: 'success', message: 'Demande d’ami envoyée.' })
      } else {
        const to = email.trim()
        const { email: result } = await inviteFriend.mutateAsync({ email: to })
        setEmail('')
        if (result) {
          setInviteFeedback({
            variant: result.sent ? 'success' : 'info',
            message: describeInviteEmailResult(to, result),
          })
        }
      }
    } catch (error) {
      setInviteError(
        describeActionError(error, 'Impossible d’envoyer l’invitation.'),
      )
    }
  }

  const panels: Record<SocialTab, ReactNode> = {
    fil: (
      <SocialFeed
        hasFriends={friendshipsQuery.isLoading || acceptedFriends.length > 0}
        onInviteFriend={openFriendInvite}
      />
    ),
    cercle: (
      <div className="space-y-4">
        <MyCoachCard />
        <ClaimCoachInviteCard />

        <FriendsSection embedded />

        <Card>
          <CardHeader>
            <CardTitle className="font-display font-bold">Mon code ami</CardTitle>
            <CardDescription>
              Partagez ce code pour qu’on vous ajoute sans email.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-2">
            <code className="rounded-xl bg-surface2 px-3 py-2 font-data text-sm">
              {profile?.friend_code ?? '...'}
            </code>
            <Button
              type="button"
              variant="soft"
              size="sm"
              onClick={() => void handleCopyCode()}
              disabled={!profile?.friend_code}
            >
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              {copied ? 'Copié' : 'Copier'}
            </Button>
            {canShare ? (
              <Button
                type="button"
                variant="soft"
                size="sm"
                onClick={() => void handleShareCode()}
                disabled={!profile?.friend_code}
              >
                <Share2 className="size-4" aria-hidden />
                Partager
              </Button>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="font-display font-bold">Ajouter un ami</CardTitle>
            <CardDescription>
              Une demande doit être acceptée des deux côtés.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault()
                void handleInvite()
              }}
            >
              <div className="grid grid-cols-2 gap-2" role="group" aria-label="Inviter par">
                <Button
                  type="button"
                  variant="tonal"
                  aria-pressed={inviteMode === 'email'}
                  className={
                    inviteMode === 'email'
                      ? 'outline outline-2 outline-offset-0 outline-accent-ui'
                      : undefined
                  }
                  onClick={() => setInviteMode('email')}
                >
                  Email
                </Button>
                <Button
                  type="button"
                  variant="tonal"
                  aria-pressed={inviteMode === 'code'}
                  className={
                    inviteMode === 'code'
                      ? 'outline outline-2 outline-offset-0 outline-accent-ui'
                      : undefined
                  }
                  onClick={() => setInviteMode('code')}
                >
                  Code
                </Button>
              </div>

              {inviteMode === 'email' ? (
                <div className="space-y-2">
                  <Label htmlFor="friend-email">Email de votre ami</Label>
                  <Input
                    ref={inviteInputRef}
                    id="friend-email"
                    type="email"
                    inputMode="email"
                    enterKeyHint="send"
                    value={email}
                    placeholder="ami@example.com"
                    autoComplete="email"
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </div>
              ) : (
                <div className="space-y-2">
                  <Label htmlFor="friend-code">Code ami</Label>
                  <Input
                    ref={inviteInputRef}
                    id="friend-code"
                    autoCapitalize="characters"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="send"
                    value={friendCode}
                    placeholder="RCOACH-ABC123"
                    onChange={(event) => setFriendCode(event.target.value.toUpperCase())}
                  />
                </div>
              )}

              <Button
                type="submit"
                variant="pill"
                disabled={inviteFriend.isPending}
              >
                {inviteFriend.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <UserPlus className="size-4" />
                )}
                Envoyer l’invitation
              </Button>

              {inviteFeedback ? (
                <FeedbackMessage variant={inviteFeedback.variant}>
                  {inviteFeedback.message}
                </FeedbackMessage>
              ) : null}
              {inviteError ? (
                <FeedbackMessage variant="error">{inviteError}</FeedbackMessage>
              ) : null}
            </form>
          </CardContent>
        </Card>

        {pendingOutgoing.length > 0 ? (
          <Card>
            <CardHeader>
              <CardTitle className="font-display font-bold">En attente</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {pendingOutgoing.map((friendship) => {
                const label = getPendingInvitationLabel(friendship, userId)

                return (
                  <div
                    key={friendship.id}
                    className="flex flex-wrap items-center justify-end gap-x-2 rounded-xl bg-surface2 py-1 pl-3 pr-1 text-sm text-muted-foreground"
                    data-testid="pending-invitation"
                  >
                    <span className="min-w-0 flex-1 basis-56 truncate">
                      {label} — en attente d’acceptation
                    </span>
                    {friendship.invited_email ? (
                      <Button
                        type="button"
                        variant="ghost"
                        className="h-11 shrink-0 px-3 text-sm font-semibold text-foreground"
                        disabled={resendInvite.isPending}
                        onClick={() =>
                          void handleResendInvitation(friendship.id, friendship.invited_email!)
                        }
                      >
                        Renvoyer l’email
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-11 shrink-0 px-3 text-sm font-semibold text-foreground"
                      disabled={removeFriend.isPending}
                      onClick={() => void handleCancelInvitation(friendship.id, label)}
                    >
                      Annuler
                    </Button>
                  </div>
                )
              })}
            </CardContent>
          </Card>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle className="font-display font-bold">Tous mes amis</CardTitle>
            {friendshipsQuery.isLoading ? null : (
              <CardDescription>
                {acceptedFriends.length === 0
                  ? 'Aucun ami pour le moment.'
                  : `${acceptedFriends.length} ami${acceptedFriends.length > 1 ? 's' : ''}`}
              </CardDescription>
            )}
          </CardHeader>
          <CardContent className="space-y-2">
            {friendshipsQuery.isLoading ? (
              <div aria-busy="true" className="space-y-2">
                <span className="sr-only">Chargement</span>
                <Skeleton className="h-[68px] rounded-xl" />
                <Skeleton className="h-[68px] rounded-xl" />
              </div>
            ) : null}

            {!friendshipsQuery.isLoading && acceptedFriends.length === 0 ? (
              <Button
                type="button"
                variant="tonal"
                className="h-11 w-full"
                onClick={focusInviteField}
              >
                <UserPlus className="size-4" aria-hidden />
                Inviter un ami
              </Button>
            ) : null}

            {acceptedFriends.map(({ friendship, friend }) => (
              <div
                key={friendship.id}
                className="flex items-center justify-between gap-3 rounded-xl bg-surface2 p-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Link
                    to="/app/friends/$friendId"
                    params={{ friendId: friend.id }}
                    className="flex min-w-0 items-center gap-3 rounded-xl transition-colors hover:bg-surface"
                  >
                    <UserAvatar
                      displayName={friend.display_name}
                      avatarUrl={friend.avatar_url}
                      isPremium={friend.is_premium ?? false}
                      size="md"
                    />
                    <p className="truncate font-display font-bold">
                      {friend.display_name}
                    </p>
                  </Link>
                </div>
                <div className="flex shrink-0 gap-2">
                  <FriendMotivationSendButton
                    friendName={friend.display_name}
                    variant="soft"
                    sentDisplay={getSentMotivationDisplay(sentMotivations, friend.id)}
                    onSend={() =>
                      setMotivationTarget({
                        id: friend.id,
                        name: friend.display_name,
                      })
                    }
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Retirer ${friend.display_name}`}
                    disabled={removeFriend.isPending}
                    onClick={() =>
                      void handleRemoveFriend(friendship.id, friend.display_name)
                    }
                  >
                    <UserMinus className="size-4" />
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    ),
  }

  return (
    <div className="space-y-4">
      <AthleteGreetingHeader
        displayName={profile?.display_name}
        avatarUrl={profile?.avatar_url}
        isPremium={profile?.is_premium ?? false}
        subtitle="Les séances de ton cercle."
      />

      <h1 className="m-0 text-[28px] font-bold leading-[1.15] tracking-[-0.01em]">
        Social
      </h1>

      <SwipeableTabPanels
        value={tab}
        onChange={selectTab}
        tabs={SOCIAL_TABS.map(({ value, label }) => ({
          id: value,
          label,
          panel: panels[value],
        }))}
        label="Sections de Social"
        tabTestIdPrefix="social-tab"
        listClassName="grid-cols-2 gap-1 rounded-full"
        triggerClassName="rounded-full text-text2"
        fitActivePanelHeight
      />

      <MotivationPickerDialog
        open={motivationTarget != null}
        onOpenChange={(open) => {
          if (!open) {
            setMotivationTarget(null)
          }
        }}
        recipientId={motivationTarget?.id ?? ''}
        recipientName={motivationTarget?.name ?? ''}
      />
    </div>
  )
}
