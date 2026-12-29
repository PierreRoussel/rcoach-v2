import type { Friendship, FriendMotivation, FriendProfileSummary } from '@/lib/graphql/operations'
import type { MotivationNotification } from '@/lib/social/motivation-notifications'
import { buildMotivationNotificationsByFriend } from '@/lib/social/motivation-notifications'

export function getFriendUserId(
  friendship: Friendship,
  currentUserId: string,
): string | null {
  if (friendship.requester_id === currentUserId) {
    return friendship.addressee_id
  }
  if (friendship.addressee_id === currentUserId) {
    return friendship.requester_id
  }
  return null
}

export function getFriendProfile(
  friendship: Friendship,
  currentUserId: string,
): FriendProfileSummary | null {
  if (friendship.requester_id === currentUserId) {
    return friendship.addressee ?? null
  }
  if (friendship.addressee_id === currentUserId) {
    return friendship.requester ?? null
  }
  return null
}

/**
 * Libellé d'une demande d'ami envoyée et pas encore acceptée. Le profil du destinataire
 * n'est lisible qu'après acceptation (audit sécurité S1) : à défaut de nom, on affiche
 * l'email invité ou la date d'envoi pour distinguer les demandes.
 */
export function getPendingInvitationLabel(
  friendship: Friendship,
  currentUserId: string,
): string {
  const name = getFriendProfile(friendship, currentUserId)?.display_name?.trim()
  if (name) return name
  if (friendship.invited_email) return friendship.invited_email
  const sentAt = new Date(friendship.created_at)
  if (Number.isNaN(sentAt.getTime())) return 'Demande d’ami'
  const day = sentAt.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
  return `Demande d’ami du ${day}`
}

/** Demande que l'utilisateur a déjà envoyée à cette adresse ou à ce compte. */
export function findPendingInvitation(
  friendships: Friendship[],
  target: { requesterId: string | undefined; email: string; addresseeId?: string },
): Friendship | null {
  return (
    friendships.find(
      (friendship) =>
        friendship.status === 'pending' &&
        friendship.requester_id === target.requesterId &&
        (friendship.invited_email?.toLowerCase() === target.email ||
          (target.addresseeId != null && friendship.addressee_id === target.addresseeId)),
    ) ?? null
  )
}

/** Message affiché après une demande envoyée par email, fidèle à ce qui est réellement parti. */
export function describeInviteEmailResult(
  to: string,
  result: { sent: true } | { sent: false; reason: string | null },
): string {
  if (result.sent) return `Email d’invitation envoyé à ${to}.`
  const cause = result.reason ?? 'L’email n’a pas pu partir.'
  return `Demande enregistrée. ${cause} Prévenez votre ami ou partagez-lui votre code.`
}

export type FriendRecapItem = {
  friendshipId: string
  friend: FriendProfileSummary
  motivationNotification: MotivationNotification | null
}

export function buildFriendRecapList(
  friendships: Friendship[],
  incomingUnread: FriendMotivation[],
  unseenHeartReplies: FriendMotivation[],
  currentUserId: string,
  limit = 5,
): FriendRecapItem[] {
  const notificationsByFriend = buildMotivationNotificationsByFriend(
    incomingUnread,
    unseenHeartReplies,
  )

  const items = friendships
    .map((friendship) => {
      const friend = getFriendProfile(friendship, currentUserId)
      if (!friend) {
        return null
      }

      return {
        friendshipId: friendship.id,
        friend,
        motivationNotification: notificationsByFriend.get(friend.id) ?? null,
      }
    })
    .filter((item): item is FriendRecapItem => item != null)

  items.sort((left, right) => {
    const leftUnread = left.motivationNotification ? 1 : 0
    const rightUnread = right.motivationNotification ? 1 : 0
    if (leftUnread !== rightUnread) {
      return rightUnread - leftUnread
    }

    return left.friend.display_name.localeCompare(right.friend.display_name, 'fr')
  })

  return items.slice(0, limit)
}
