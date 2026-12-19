import type { NhostClient } from '@nhost/nhost-js'

import { graphqlRequest } from '@/lib/graphql/request'

import type { RoadmapStats, SubmissionDraft, SubmissionKind } from './roadmap'

export const GET_ROADMAP_STATS = `
  query RoadmapStats {
    roadmap_item_stats {
      item_slug
      vote_count
      comment_count
    }
  }
`

export const GET_MY_ROADMAP_VOTES = `
  query MyRoadmapVotes($userId: uuid!) {
    roadmap_votes(where: { user_id: { _eq: $userId } }) {
      item_slug
    }
  }
`

export const INSERT_ROADMAP_VOTE = `
  mutation InsertRoadmapVote($slug: String!) {
    insert_roadmap_votes_one(object: { item_slug: $slug }) {
      item_slug
    }
  }
`

export const DELETE_ROADMAP_VOTE = `
  mutation DeleteRoadmapVote($slug: String!, $userId: uuid!) {
    delete_roadmap_votes(where: { item_slug: { _eq: $slug }, user_id: { _eq: $userId } }) {
      affected_rows
    }
  }
`

const COMMENT_FIELDS = `
  id
  item_slug
  author_name
  author_is_team
  body
  is_pinned
  created_at
`

export const GET_ROADMAP_COMMENTS_PUBLIC = `
  query RoadmapCommentsPublic($slug: String!) {
    roadmap_comments(
      where: { item_slug: { _eq: $slug } }
      order_by: [{ is_pinned: desc }, { created_at: asc }]
    ) {
      ${COMMENT_FIELDS}
    }
  }
`

export const GET_ROADMAP_COMMENTS_USER = `
  query RoadmapCommentsUser($slug: String!) {
    roadmap_comments(
      where: { item_slug: { _eq: $slug }, is_hidden: { _eq: false } }
      order_by: [{ is_pinned: desc }, { created_at: asc }]
    ) {
      ${COMMENT_FIELDS}
      user_id
    }
  }
`

export const INSERT_ROADMAP_COMMENT = `
  mutation InsertRoadmapComment($slug: String!, $body: String!, $pinned: Boolean!) {
    insert_roadmap_comments_one(object: { item_slug: $slug, body: $body, is_pinned: $pinned }) {
      id
    }
  }
`

export const DELETE_ROADMAP_COMMENT = `
  mutation DeleteRoadmapComment($id: uuid!) {
    delete_roadmap_comments_by_pk(id: $id) {
      id
    }
  }
`

export const HIDE_ROADMAP_COMMENT = `
  mutation HideRoadmapComment($id: uuid!) {
    update_roadmap_comments_by_pk(pk_columns: { id: $id }, _set: { is_hidden: true }) {
      id
    }
  }
`

export const INSERT_ROADMAP_SUBMISSION = `
  mutation InsertRoadmapSubmission($object: roadmap_submissions_insert_input!) {
    insert_roadmap_submissions_one(object: $object) {
      id
    }
  }
`

const SUBMISSION_FIELDS = `
  id
  user_id
  kind
  title
  description
  expected
  category
  screen
  platform
  app_version
  status
  response
  created_at
`

export const GET_MY_ROADMAP_SUBMISSIONS = `
  query MyRoadmapSubmissions($userId: uuid!) {
    roadmap_submissions(where: { user_id: { _eq: $userId } }, order_by: { created_at: desc }) {
      ${SUBMISSION_FIELDS}
    }
  }
`

export const LIST_ROADMAP_SUBMISSIONS = `
  query ListRoadmapSubmissions($kind: String!) {
    roadmap_submissions(where: { kind: { _eq: $kind } }, order_by: { created_at: desc }, limit: 200) {
      ${SUBMISSION_FIELDS}
    }
  }
`

export const UPDATE_ROADMAP_SUBMISSION = `
  mutation UpdateRoadmapSubmission($id: uuid!, $status: String!, $response: String!) {
    update_roadmap_submissions_by_pk(pk_columns: { id: $id }, _set: { status: $status, response: $response }) {
      id
    }
  }
`

export type RoadmapComment = {
  id: string
  item_slug: string
  author_name: string
  author_is_team: boolean
  body: string
  is_pinned: boolean
  created_at: string
  user_id?: string
}

export type SubmissionStatus = 'received' | 'published' | 'merged' | 'rejected' | 'in_progress' | 'fixed'

export type RoadmapSubmission = {
  id: string
  user_id: string
  kind: SubmissionKind
  title: string
  description: string
  expected: string
  category: string
  screen: string
  platform: string
  app_version: string
  status: SubmissionStatus
  response: string
  created_at: string
}

export const SUBMISSION_STATUS_LABELS: Record<SubmissionStatus, string> = {
  received: 'Reçu',
  published: 'Publiée sur la roadmap',
  merged: 'Fusionnée avec une carte',
  rejected: 'Écartée',
  in_progress: 'En correction',
  fixed: 'Corrigé',
}

export const SUBMISSION_STATUSES_BY_KIND: Record<SubmissionKind, SubmissionStatus[]> = {
  idea: ['received', 'published', 'merged', 'rejected'],
  bug: ['received', 'in_progress', 'fixed', 'rejected'],
}

export function statsFromRows(
  rows: ReadonlyArray<{ item_slug: string; vote_count: number; comment_count: number }>,
): RoadmapStats {
  return Object.fromEntries(
    rows.map((row) => [row.item_slug, { votes: row.vote_count, comments: row.comment_count }]),
  )
}

export async function fetchRoadmapStats(nhost: NhostClient): Promise<RoadmapStats> {
  const data = await graphqlRequest<{
    roadmap_item_stats: Array<{ item_slug: string; vote_count: number; comment_count: number }>
  }>(nhost, GET_ROADMAP_STATS)
  return statsFromRows(data.roadmap_item_stats)
}

export async function fetchMyRoadmapVotes(nhost: NhostClient, userId: string): Promise<Set<string>> {
  const data = await graphqlRequest<{ roadmap_votes: Array<{ item_slug: string }> }>(
    nhost,
    GET_MY_ROADMAP_VOTES,
    { userId },
  )
  return new Set(data.roadmap_votes.map((row) => row.item_slug))
}

export async function setRoadmapVote(
  nhost: NhostClient,
  { slug, userId, liked }: { slug: string; userId: string; liked: boolean },
) {
  if (liked) {
    await graphqlRequest(nhost, INSERT_ROADMAP_VOTE, { slug })
  } else {
    await graphqlRequest(nhost, DELETE_ROADMAP_VOTE, { slug, userId })
  }
}

export async function fetchRoadmapComments(
  nhost: NhostClient,
  slug: string,
  authenticated: boolean,
): Promise<RoadmapComment[]> {
  const data = await graphqlRequest<{ roadmap_comments: RoadmapComment[] }>(
    nhost,
    authenticated ? GET_ROADMAP_COMMENTS_USER : GET_ROADMAP_COMMENTS_PUBLIC,
    { slug },
  )
  return data.roadmap_comments
}

/** Plateforme et version jointes automatiquement à un signalement de bug. */
export function describeClientPlatform(
  nav: Pick<Navigator, 'userAgent'> | undefined,
  isNative: boolean,
): string {
  const ua = nav?.userAgent ?? ''
  const os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad/i.test(ua) ? 'iOS' : /Windows/i.test(ua) ? 'Windows' : /Mac OS/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : 'Inconnu'
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Navigateur'
  return isNative ? `Application ${os}` : `Web · ${os} · ${browser}`
}

export function submissionInput(
  draft: SubmissionDraft,
  { platform, appVersion }: { platform: string; appVersion: string },
) {
  return {
    kind: draft.kind,
    title: draft.title.trim(),
    description: draft.description.trim(),
    expected: draft.kind === 'bug' ? draft.expected.trim() : '',
    category: draft.category,
    screen: draft.kind === 'bug' ? draft.screen.trim() : '',
    platform: draft.kind === 'bug' ? platform : '',
    app_version: draft.kind === 'bug' ? appVersion : '',
  }
}
