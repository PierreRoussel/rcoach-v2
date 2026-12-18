/**
 * Permissions du fil Social lues depuis la metadata Hasura : une publication n'est
 * visible que de son auteur et de ses amis acceptés, et on ne publie que sa séance.
 */
import { describe, expect, it } from 'vitest'

import {
  canInsert,
  canSelect,
  getPermission,
  type FixtureDb,
} from '@/lib/permissions/hasura-permission-eval'

const AUTHOR = 'author'
const FRIEND = 'friend'
const PENDING = 'pending-friend'
const STRANGER = 'stranger'

const post = { id: 'fp1', user_id: AUTHOR, workout_id: 'w1' }

function fixture(): FixtureDb {
  return {
    profiles: [AUTHOR, FRIEND, PENDING, STRANGER].map((id) => ({ id })),
    friendships: [
      { id: 'f1', requester_id: FRIEND, addressee_id: AUTHOR, status: 'accepted' },
      { id: 'f2', requester_id: AUTHOR, addressee_id: PENDING, status: 'pending' },
    ],
    workouts: [
      { id: 'w1', user_id: AUTHOR },
      { id: 'w2', user_id: FRIEND },
    ],
    feed_posts: [post],
  }
}

describe('feed_posts permissions', () => {
  it('lecture : auteur et amis acceptés uniquement', () => {
    const db = fixture()
    expect(canSelect(db, 'feed_posts', post, AUTHOR)).toBe(true)
    expect(canSelect(db, 'feed_posts', post, FRIEND)).toBe(true)
    expect(canSelect(db, 'feed_posts', post, PENDING)).toBe(false)
    expect(canSelect(db, 'feed_posts', post, STRANGER)).toBe(false)
  })

  it('amitié acceptée dans l’autre sens : visible aussi', () => {
    const db = fixture()
    db.friendships = [{ id: 'f3', requester_id: AUTHOR, addressee_id: FRIEND, status: 'accepted' }]
    expect(canSelect(db, 'feed_posts', post, FRIEND)).toBe(true)
  })

  it('publication : sa propre séance seulement, jamais au nom d’un autre', () => {
    const db = { ...fixture(), feed_posts: [] }
    const own = { id: 'new', workout_id: 'w1', format: 'gauges', caption: '', snapshot: {} }
    expect(canInsert(db, 'feed_posts', own, AUTHOR)).toBe(true)
    expect(canInsert(db, 'feed_posts', { ...own, workout_id: 'w2' }, AUTHOR)).toBe(false)
    expect(canInsert(db, 'feed_posts', { ...own, user_id: FRIEND }, AUTHOR)).toBe(false)
  })

  it('photo : seulement un fichier du fil téléversé par l’auteur', () => {
    const db: FixtureDb = {
      ...fixture(),
      feed_posts: [],
      files: [
        { id: 'own-photo', bucket_id: 'feed-photos', uploaded_by_user_id: AUTHOR },
        { id: 'friend-photo', bucket_id: 'feed-photos', uploaded_by_user_id: FRIEND },
        { id: 'own-avatar', bucket_id: 'avatars', uploaded_by_user_id: AUTHOR },
      ],
    }
    const photo = { id: 'new', workout_id: 'w1', format: 'photo', caption: '', snapshot: {} }
    expect(canInsert(db, 'feed_posts', { ...photo, photo_file_id: 'own-photo' }, AUTHOR)).toBe(true)
    // Photo d'un ami (identifiant connu par son fil) : la republier l'exposerait à d'autres.
    expect(canInsert(db, 'feed_posts', { ...photo, photo_file_id: 'friend-photo' }, AUTHOR)).toBe(false)
    expect(canInsert(db, 'feed_posts', { ...photo, photo_file_id: 'own-avatar' }, AUTHOR)).toBe(false)
    expect(canInsert(db, 'feed_posts', { ...photo, photo_file_id: 'missing' }, AUTHOR)).toBe(false)
    expect(canInsert(db, 'feed_posts', { ...photo, format: 'gauges', photo_file_id: null }, AUTHOR)).toBe(true)
  })

  it('pas de modification ; suppression réservée à l’auteur', () => {
    expect(getPermission('feed_posts', 'update')).toBeNull()
    expect(getPermission('feed_posts', 'delete')?.filter).toEqual({
      user_id: { _eq: 'X-Hasura-User-Id' },
    })
  })
})
