import { useState } from 'react'
import { Link } from '@tanstack/react-router'

import { Button } from '@/components/ui/button'
import { FriendRecapRow } from '@/components/social/FriendRecapRow'
import { FriendProfileSummaryDrawer } from '@/components/social/FriendProfileSummaryDrawer'
import type { FriendProfileSummaryTarget } from '@/components/social/FriendProfileSummaryDrawer'
import { FriendRequestRow } from '@/components/social/FriendRequestRow'
import { MotivationPickerDialog } from '@/components/social/MotivationPickerDialog'
import { MotivationRevealOverlay } from '@/components/social/MotivationRevealOverlay'
import {
  useFriendRecap,
  usePendingIncomingFriendRequests,
  useRespondFriendRequest,
  useSentMotivations,
} from '@/hooks/useFriends'
import { getSentMotivationDisplay } from '@/lib/social/sent-motivation'
import type { MotivationNotification } from '@/lib/social/motivation-notifications'

type FriendsSectionProps = {
  /** Sur la page Social elle-même : pas de renvoi vers « Voir tout » / « Ajouter un ami ». */
  embedded?: boolean
}

export function FriendsSection({ embedded = false }: FriendsSectionProps = {}) {
  const { items, isLoading } = useFriendRecap(5)
  const { pending, isLoading: pendingLoading } = usePendingIncomingFriendRequests()
  const respondRequest = useRespondFriendRequest()
  const { data: sentMotivations = [] } = useSentMotivations()
  const [respondingId, setRespondingId] = useState<string | null>(null)
  const [pickerFriend, setPickerFriend] = useState<{
    id: string
    name: string
  } | null>(null)
  const [activeNotification, setActiveNotification] = useState<MotivationNotification | null>(
    null,
  )
  const [profileFriend, setProfileFriend] = useState<FriendProfileSummaryTarget | null>(null)
  const [profileDrawerOpen, setProfileDrawerOpen] = useState(false)

  async function handleRespond(friendshipId: string, accept: boolean) {
    setRespondingId(friendshipId)

    try {
      await respondRequest.mutateAsync({ friendshipId, accept })
    } finally {
      setRespondingId(null)
    }
  }

  function openFriendProfile(item: (typeof items)[number]) {
    setProfileFriend({
      id: item.friend.id,
      displayName: item.friend.display_name,
      avatarUrl: item.friend.avatar_url,
      isPremium: item.friend.is_premium ?? false,
      activity: item.activity,
    })
    setProfileDrawerOpen(true)
  }

  if (isLoading || pendingLoading) {
    return <p className="text-sm text-text2">Chargement de vos amis...</p>
  }

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold">Mes amis</h2>
          <p className="text-sm text-text2">
            Streaks et encouragements.
          </p>
        </div>
        {embedded ? null : (
          <Button variant="soft" size="sm" asChild>
            <Link to="/app/friends">Voir tout</Link>
          </Button>
        )}
      </div>

      {pending.length > 0 ? (
        <div className="space-y-4">
          {pending.map((friendship) => {
            const requester = friendship.requester
            const name =
              requester?.display_name ?? friendship.invited_email ?? 'Utilisateur'

            return (
              <FriendRequestRow
                key={friendship.id}
                displayName={name}
                avatarUrl={requester?.avatar_url ?? null}
                isPremium={requester?.is_premium ?? false}
                isResponding={respondingId === friendship.id}
                onAccept={() => void handleRespond(friendship.id, true)}
                onDecline={() => void handleRespond(friendship.id, false)}
              />
            )
          })}
        </div>
      ) : null}

      {items.length === 0 && pending.length === 0 ? (
        <div className="rounded-[20px] bg-surface p-5 text-center">
          <p className="text-sm text-text2">
            Ajoutez des amis pour suivre leurs streaks.
          </p>
          {embedded ? null : (
            <Button variant="soft" className="mt-4" asChild>
              <Link to="/app/friends">Ajouter un ami</Link>
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <FriendRecapRow
              key={item.friendshipId}
              friendId={item.friend.id}
              displayName={item.friend.display_name}
              avatarUrl={item.friend.avatar_url}
              isPremium={item.friend.is_premium ?? false}
              activity={item.activity}
              motivationNotification={item.motivationNotification}
              sentDisplay={getSentMotivationDisplay(sentMotivations, item.friend.id)}
              onSendMotivation={() =>
                setPickerFriend({ id: item.friend.id, name: item.friend.display_name })
              }
              onOpenMotivation={() => {
                if (item.motivationNotification) {
                  setActiveNotification(item.motivationNotification)
                }
              }}
              onOpenProfile={() => openFriendProfile(item)}
            />
          ))}
        </div>
      )}

      <MotivationPickerDialog
        open={pickerFriend != null}
        onOpenChange={(open) => {
          if (!open) {
            setPickerFriend(null)
          }
        }}
        recipientId={pickerFriend?.id ?? ''}
        recipientName={pickerFriend?.name ?? ''}
      />

      <MotivationRevealOverlay
        notification={activeNotification}
        onClose={() => setActiveNotification(null)}
      />

      <FriendProfileSummaryDrawer
        friend={profileFriend}
        open={profileDrawerOpen}
        onOpenChange={(open) => {
          setProfileDrawerOpen(open)
          if (!open) {
            setProfileFriend(null)
          }
        }}
        sentDisplay={
          profileFriend
            ? getSentMotivationDisplay(sentMotivations, profileFriend.id)
            : null
        }
        onSendMotivation={() => {
          if (!profileFriend) {
            return
          }

          setPickerFriend({ id: profileFriend.id, name: profileFriend.displayName })
        }}
      />
    </section>
  )
}
