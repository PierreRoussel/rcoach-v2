import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { Check, Copy, Loader2, UserMinus, UserPlus } from 'lucide-react'
import { useMemo, useState } from 'react'

import { AthleteGreetingHeader } from '@/components/app/AthleteGreetingHeader'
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
import { FriendMotivationSendButton } from '@/components/social/FriendMotivationSendButton'
import { MotivationPickerDialog } from '@/components/social/MotivationPickerDialog'
import { FriendsSection } from '@/components/social/FriendsSection'
import { SocialFeed } from '@/components/social/feed/SocialFeed'
import {
  useFriendships,
  useInviteFriend,
  useRemoveFriend,
  useSentMotivations,
} from '@/hooks/useFriends'
import { useMyProfile } from '@/hooks/useProfile'
import { SOCIAL_TABS, parseSocialTab, type SocialTab } from '@/lib/app/main-nav'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { isValidFriendCode, normalizeFriendCode } from '@/lib/social/friend-code'
import { getFriendProfile } from '@/lib/social/friend-utils'
import { getSentMotivationDisplay } from '@/lib/social/sent-motivation'
import { cn } from '@/lib/utils'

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
  const { data: sentMotivations = [] } = useSentMotivations()

  const [inviteMode, setInviteMode] = useState<'email' | 'code'>('email')
  const [email, setEmail] = useState('')
  const [friendCode, setFriendCode] = useState('')
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [inviteError, setInviteError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [motivationTarget, setMotivationTarget] = useState<{
    id: string
    name: string
  } | null>(null)

  const friendships = friendshipsQuery.data ?? []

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

    await navigator.clipboard.writeText(profile.friend_code)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }

  async function handleInvite() {
    setSuccessMessage(null)
    setInviteError(null)

    try {
      if (inviteMode === 'code') {
        const normalized = normalizeFriendCode(friendCode)
        if (!isValidFriendCode(normalized)) {
          throw new Error('Format attendu : RCOACH-XXXXXX')
        }
        await inviteFriend.mutateAsync({ friendCode: normalized })
        setFriendCode('')
      } else {
        await inviteFriend.mutateAsync({ email })
        setEmail('')
      }
      setSuccessMessage('Invitation envoyée.')
    } catch (error) {
      setInviteError(
        error instanceof Error ? error.message : 'Impossible d’envoyer l’invitation.',
      )
    }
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

      <div
        role="tablist"
        aria-label="Sections de Social"
        className="grid grid-cols-2 gap-1 rounded-full bg-surface2 p-1"
      >
        {SOCIAL_TABS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            data-testid={`social-tab-${value}`}
            className={cn(
              'h-10 rounded-full text-sm font-semibold transition-colors',
              tab === value ? 'bg-surface text-foreground' : 'text-text2',
            )}
            onClick={() =>
              void navigate({
                search: value === 'cercle' ? { tab: 'cercle' } : {},
                replace: true,
              })
            }
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'fil' ? <SocialFeed /> : null}

      {tab === 'cercle' ? (
        <>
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
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="font-display font-bold">Ajouter un ami</CardTitle>
              <CardDescription>
                Une demande doit être acceptée des deux côtés.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="tonal"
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
                    id="friend-email"
                    type="email"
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
                    id="friend-code"
                    value={friendCode}
                    placeholder="RCOACH-ABC123"
                    onChange={(event) => setFriendCode(event.target.value.toUpperCase())}
                  />
                </div>
              )}

              <Button
                type="button"
                variant="pill"
                disabled={inviteFriend.isPending}
                onClick={() => void handleInvite()}
              >
                {inviteFriend.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <UserPlus className="size-4" />
                )}
                Envoyer l’invitation
              </Button>

              {successMessage ? (
                <FeedbackMessage variant="success">{successMessage}</FeedbackMessage>
              ) : null}
              {inviteError ? (
                <FeedbackMessage variant="error">{inviteError}</FeedbackMessage>
              ) : null}
            </CardContent>
          </Card>

          {pendingOutgoing.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle className="font-display font-bold">En attente</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {pendingOutgoing.map((friendship) => {
                  const friend = getFriendProfile(friendship, userId)
                  const label =
                    friend?.display_name ?? friendship.invited_email ?? 'Invitation'

                  return (
                    <div
                      key={friendship.id}
                      className="rounded-xl bg-surface2 px-3 py-2 text-sm text-muted-foreground"
                    >
                      {label} — en attente d’acceptation
                    </div>
                  )
                })}
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle className="font-display font-bold">Tous mes amis</CardTitle>
              <CardDescription>
                {acceptedFriends.length === 0
                  ? 'Aucun ami pour le moment.'
                  : `${acceptedFriends.length} ami${acceptedFriends.length > 1 ? 's' : ''}`}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {friendshipsQuery.isLoading ? (
                <p className="text-sm text-muted-foreground">Chargement...</p>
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
                      onClick={() => void removeFriend.mutateAsync(friendship.id)}
                    >
                      <UserMinus className="size-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </>
      ) : null}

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
