import type { RecapModel } from '@/lib/workout/recap-metrics'

export const FEED_CAPTION_MAX_LENGTH = 140
/** Points de la courbe de tonnage conservés dans la publication (tuile compacte). */
export const FEED_TIMELINE_MAX_POINTS = 30

export type FeedPostFormat = 'photo' | 'gauges'

export type FeedTimelinePoint = { cumulative: number; hasWork: boolean; isRecord: boolean }

/** Chiffres figés au moment de la publication : le fil ne relit pas les séries de l'auteur. */
export type FeedPostSnapshot = {
  title: string
  durationSeconds: number
  tonnageKg: number
  setsCount: number
  loadScore: number
  recordsCount: number
  /** En charge seulement : les anciennes apps afficheraient « 0 kg » pour un record en reps. */
  bestRecord: null | { name: string; weightKg: number; reps: number }
  /** Meilleur record sans charge, en reps ou en durée. */
  unloadedRecord: null | { name: string; reps: number | null; durationSeconds: number | null }
  avgBpm: number | null
  muscles: Array<{ label: string; pct: number }>
  timeline: FeedTimelinePoint[]
}

/** Réduit une série à `max` points en gardant le dernier et les records. */
export function downsampleTimeline<T extends { isRecord: boolean }>(points: T[], max: number): T[] {
  if (points.length <= max) {
    return points
  }
  const bucket = points.length / max
  return Array.from({ length: max }, (_, index) => {
    const start = Math.floor(index * bucket)
    const end = Math.max(start + 1, Math.floor((index + 1) * bucket))
    const slice = points.slice(start, end)
    const last = slice[slice.length - 1]
    return slice.some((point) => point.isRecord) ? { ...last, isRecord: true } : last
  })
}

export function buildFeedPostSnapshot(model: RecapModel): FeedPostSnapshot {
  const record = model.bestRecord
  return {
    title: model.title,
    durationSeconds: Math.round(model.durationSeconds),
    tonnageKg: Math.round(model.tonnageKg),
    setsCount: model.setsCount,
    loadScore: model.load.score,
    recordsCount: model.records.length,
    bestRecord:
      record?.weightKg != null
        ? { name: record.name, weightKg: record.weightKg, reps: record.reps ?? 0 }
        : null,
    unloadedRecord:
      record && record.weightKg == null
        ? { name: record.name, reps: record.reps, durationSeconds: record.durationSeconds }
        : null,
    avgBpm: model.heart?.avgBpm ?? model.heartSummary?.avgBpm ?? null,
    muscles: model.muscles.slice(0, 3).map(({ label, pct }) => ({ label, pct })),
    timeline: downsampleTimeline(model.tonnageMinutes, FEED_TIMELINE_MAX_POINTS).map(
      ({ cumulative, hasWork, isRecord }) => ({
        cumulative: Math.round(cumulative),
        hasWork,
        isRecord,
      }),
    ),
  }
}

function toNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Lecture défensive du JSON stocké : une publication mal formée ne casse jamais le fil. */
export function parseFeedPostSnapshot(raw: unknown): FeedPostSnapshot {
  const source = isObject(raw) ? raw : {}
  const record = isObject(source.bestRecord) ? source.bestRecord : null
  const unloaded = isObject(source.unloadedRecord) ? source.unloadedRecord : null
  const positive = (value: unknown) => toNumber(value) || null

  return {
    title: typeof source.title === 'string' && source.title.trim() ? source.title : 'Séance',
    durationSeconds: toNumber(source.durationSeconds),
    tonnageKg: toNumber(source.tonnageKg),
    setsCount: toNumber(source.setsCount),
    loadScore: toNumber(source.loadScore),
    recordsCount: toNumber(source.recordsCount),
    bestRecord:
      record && typeof record.name === 'string'
        ? { name: record.name, weightKg: toNumber(record.weightKg), reps: toNumber(record.reps) }
        : null,
    unloadedRecord:
      unloaded &&
      typeof unloaded.name === 'string' &&
      (positive(unloaded.reps) ?? positive(unloaded.durationSeconds)) != null
        ? {
            name: unloaded.name,
            reps: positive(unloaded.reps),
            durationSeconds: positive(unloaded.durationSeconds),
          }
        : null,
    avgBpm: typeof source.avgBpm === 'number' ? source.avgBpm : null,
    muscles: Array.isArray(source.muscles)
      ? source.muscles
          .filter(isObject)
          .filter((muscle) => typeof muscle.label === 'string')
          .map((muscle) => ({ label: muscle.label as string, pct: toNumber(muscle.pct) }))
      : [],
    timeline: Array.isArray(source.timeline)
      ? source.timeline.filter(isObject).map((point) => ({
          cumulative: toNumber(point.cumulative),
          hasWork: point.hasWork !== false,
          isRecord: point.isRecord === true,
        }))
      : [],
  }
}

export function normalizeFeedCaption(caption: string): string {
  return caption.replace(/\s+/g, ' ').trim().slice(0, FEED_CAPTION_MAX_LENGTH)
}

/** Une publication « photo » sans photo retombe sur les jauges. */
export function resolveFeedPostFormat(format: FeedPostFormat, hasPhoto: boolean): FeedPostFormat {
  return format === 'photo' && hasPhoto ? 'photo' : 'gauges'
}

/** « à l’instant », « il y a 12 min », « il y a 3 h », « hier », « il y a 4 j », puis la date. */
export function formatFeedPostAge(createdAt: string, now: Date = new Date()): string {
  const created = new Date(createdAt)
  const minutes = Math.floor((now.getTime() - created.getTime()) / 60_000)
  if (!Number.isFinite(minutes) || minutes < 1) return 'à l’instant'
  if (minutes < 60) return `il y a ${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `il y a ${hours} h`
  const days = Math.floor(hours / 24)
  if (days === 1) return 'hier'
  if (days < 7) return `il y a ${days} j`
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(created)
}

export function isCoachRole(role: string | null | undefined): boolean {
  return role === 'coach' || role === 'both'
}

// ---- Messages coach ----

export const COACH_POST_MAX_LENGTH = 500

/** Garde les sauts de ligne voulus, retire les espaces superflus, borne la longueur. */
export function normalizeCoachPostBody(body: string): string {
  return body
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, COACH_POST_MAX_LENGTH)
}

export function isValidCoachPostBody(body: string): boolean {
  return normalizeCoachPostBody(body).length > 0
}

export type FeedItem<W, C> =
  | { kind: 'workout'; id: string; createdAt: string; post: W }
  | { kind: 'coach'; id: string; createdAt: string; post: C }

/** Fil unique : séances publiées et messages coach, du plus récent au plus ancien. */
export function mergeFeedItems<
  W extends { id: string; created_at: string },
  C extends { id: string; created_at: string },
>(workoutPosts: W[], coachPosts: C[]): Array<FeedItem<W, C>> {
  const items: Array<FeedItem<W, C>> = [
    ...workoutPosts.map((post) => ({
      kind: 'workout' as const,
      id: `workout:${post.id}`,
      createdAt: post.created_at,
      post,
    })),
    ...coachPosts.map((post) => ({
      kind: 'coach' as const,
      id: `coach:${post.id}`,
      createdAt: post.created_at,
      post,
    })),
  ]
  return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}
