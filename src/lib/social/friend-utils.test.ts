import { describe, expect, it } from 'vitest'

import type { Friendship, FriendMotivation } from '@/lib/graphql/operations'
import {
  buildFriendRecapList,
  describeInviteEmailResult,
  findPendingInvitation,
  getPendingInvitationLabel,
} from '@/lib/social/friend-utils'

const friendA = {
  id: 'friend-a',
  display_name: 'Alice',
  avatar_url: null,
  workouts: [],
  meal_log_entries: [],
}

const friendB = {
  id: 'friend-b',
  display_name: 'Bob',
  avatar_url: null,
  workouts: [],
  meal_log_entries: [],
}

function friendship(
  id: string,
  requesterId: string,
  addresseeId: string,
  friend: typeof friendA,
): Friendship {
  return {
    id,
    requester_id: requesterId,
    addressee_id: addresseeId,
    invited_email: null,
    status: 'accepted',
    created_at: '2026-06-01T00:00:00Z',
    requester: requesterId === 'me' ? undefined : friend,
    addressee: addresseeId === 'me' ? undefined : friend,
  }
}

function unreadFrom(senderId: string): FriendMotivation {
  return {
    id: `motivation-${senderId}`,
    sender_id: senderId,
    recipient_id: 'me',
    emoji: '🔥',
    message: 'Go !',
    preset_key: 'fire',
    read_at: null,
    hearted_at: null,
    reply_message: null,
    sender_reply_seen_at: null,
    created_at: '2026-06-25T00:00:00Z',
  }
}

function heartReplyFrom(recipientId: string): FriendMotivation {
  return {
    id: `heart-${recipientId}`,
    sender_id: 'me',
    recipient_id: recipientId,
    emoji: '🔥',
    message: 'Go !',
    preset_key: 'fire',
    read_at: '2026-06-25T10:00:00Z',
    hearted_at: '2026-06-25T12:00:00Z',
    reply_message: 'Merci !',
    sender_reply_seen_at: null,
    created_at: '2026-06-24T00:00:00Z',
    recipient: {
      id: recipientId,
      display_name: recipientId === 'friend-b' ? 'Bob' : 'Alice',
      avatar_url: null,
    },
  }
}

describe('buildFriendRecapList', () => {
  it('prioritizes friends with unread motivations', () => {
    const friendships = [
      friendship('f1', 'me', 'friend-a', friendA),
      friendship('f2', 'friend-b', 'me', friendB),
    ]

    const recap = buildFriendRecapList(
      friendships,
      [unreadFrom('friend-b')],
      [],
      'me',
      5,
    )

    expect(recap.map((item) => item.friend.id)).toEqual(['friend-b', 'friend-a'])
    expect(recap[0]?.motivationNotification?.kind).toBe('received')
    expect(recap[0]?.motivationNotification?.motivation.sender_id).toBe('friend-b')
  })

  it('shows heart replies as notifications for the sender', () => {
    const friendships = [friendship('f1', 'me', 'friend-a', friendA)]

    const recap = buildFriendRecapList(
      friendships,
      [],
      [heartReplyFrom('friend-a')],
      'me',
      5,
    )

    expect(recap[0]?.motivationNotification?.kind).toBe('heart_reply')
    expect(recap[0]?.motivationNotification?.bannerEmoji).toBe('❤️')
  })

  it('limits the number of friends shown', () => {
    const friendships = [
      friendship('f1', 'me', 'friend-a', friendA),
      friendship('f2', 'me', 'friend-b', friendB),
    ]

    const recap = buildFriendRecapList(friendships, [], [], 'me', 1)
    expect(recap).toHaveLength(1)
  })
})

describe('getPendingInvitationLabel', () => {
  const base: Friendship = {
    id: 'f1',
    requester_id: 'me',
    addressee_id: 'target',
    invited_email: null,
    status: 'pending',
    created_at: '2026-12-18T10:00:00Z',
    addressee: null,
  }

  it('affiche le nom du destinataire quand il est lisible', () => {
    expect(
      getPendingInvitationLabel({ ...base, addressee: { ...friendA, id: 'target' } }, 'me'),
    ).toBe('Alice')
  })

  it('retombe sur l’email invité', () => {
    expect(
      getPendingInvitationLabel({ ...base, addressee_id: null, invited_email: 'a@b.fr' }, 'me'),
    ).toBe('a@b.fr')
  })

  it('date la demande quand le profil n’est pas lisible (demande en attente)', () => {
    expect(getPendingInvitationLabel(base, 'me')).toBe('Demande d’ami du 18 déc.')
  })
})

describe('findPendingInvitation', () => {
  const byEmail: Friendship = {
    ...friendship('f1', 'me', '', friendA),
    addressee_id: null,
    invited_email: 'Ami@Example.test',
    status: 'pending',
  }
  const byAccount: Friendship = { ...friendship('f2', 'me', 'friend-b', friendB), status: 'pending' }

  it('retrouve une demande par adresse ou par compte', () => {
    const list = [byEmail, byAccount]
    expect(findPendingInvitation(list, { requesterId: 'me', email: 'ami@example.test' })?.id).toBe('f1')
    expect(
      findPendingInvitation(list, { requesterId: 'me', email: 'b@example.test', addresseeId: 'friend-b' })?.id,
    ).toBe('f2')
  })

  it('ignore les demandes reçues, acceptées ou sans rapport', () => {
    const target = { requesterId: 'me', email: 'ami@example.test' }
    expect(findPendingInvitation([{ ...byEmail, requester_id: 'other' }], target)).toBeNull()
    expect(findPendingInvitation([{ ...byEmail, status: 'accepted' }], target)).toBeNull()
    expect(findPendingInvitation([byAccount], target)).toBeNull()
  })
})

describe('describeInviteEmailResult', () => {
  it('n’annonce un envoi que s’il a eu lieu', () => {
    expect(describeInviteEmailResult('a@b.fr', { sent: true })).toBe('Email d’invitation envoyé à a@b.fr.')
    expect(describeInviteEmailResult('a@b.fr', { sent: false, reason: null })).toContain(
      'L’email n’a pas pu partir.',
    )
    expect(describeInviteEmailResult('a@b.fr', { sent: false, reason: 'Limite atteinte.' })).toContain(
      'Limite atteinte.',
    )
  })
})
