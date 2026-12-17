import { describe, expect, it } from 'vitest'

import {
  COACH_POST_MAX_LENGTH,
  FEED_CAPTION_MAX_LENGTH,
  buildFeedPostSnapshot,
  downsampleTimeline,
  formatFeedPostAge,
  isCoachRole,
  isValidCoachPostBody,
  mergeFeedItems,
  normalizeCoachPostBody,
  normalizeFeedCaption,
  parseFeedPostSnapshot,
  resolveFeedPostFormat,
} from '@/lib/social/feed-post'
import { buildPreviewRecapModel } from '@/lib/workout/recap-preview-fixture'

describe('feed-post', () => {
  it('fige les chiffres du récap dans une publication compacte', () => {
    const model = buildPreviewRecapModel(true)
    const snapshot = buildFeedPostSnapshot(model)

    expect(snapshot.title).toBe(model.title)
    expect(snapshot.tonnageKg).toBe(Math.round(model.tonnageKg))
    expect(snapshot.loadScore).toBe(model.load.score)
    expect(snapshot.recordsCount).toBe(model.records.length)
    expect(snapshot.muscles.length).toBeLessThanOrEqual(3)
    expect(snapshot.timeline.length).toBeLessThanOrEqual(30)
    expect(snapshot.avgBpm).toBe(model.heart?.avgBpm ?? null)
  })

  it('sans montre : pas de fréquence cardiaque', () => {
    expect(buildFeedPostSnapshot(buildPreviewRecapModel(false)).avgBpm).toBeNull()
  })

  it('relit sa propre publication à l’identique', () => {
    const snapshot = buildFeedPostSnapshot(buildPreviewRecapModel(true))
    expect(parseFeedPostSnapshot(JSON.parse(JSON.stringify(snapshot)))).toEqual(snapshot)
  })

  it('tolère une publication vide ou mal formée', () => {
    for (const raw of [null, 'x', [], {}, { muscles: 'x', timeline: [1], bestRecord: 3 }]) {
      const snapshot = parseFeedPostSnapshot(raw)
      expect(snapshot.title).toBe('Séance')
      expect(snapshot.tonnageKg).toBe(0)
      expect(snapshot.bestRecord).toBeNull()
      expect(snapshot.muscles).toEqual([])
    }
  })

  it('réduit la courbe sans perdre le total ni les records', () => {
    const points = Array.from({ length: 90 }, (_, index) => ({
      cumulative: index * 10,
      isRecord: index === 41,
    }))
    const reduced = downsampleTimeline(points, 30)

    expect(reduced).toHaveLength(30)
    expect(reduced[29].cumulative).toBe(890)
    expect(reduced.filter((point) => point.isRecord)).toHaveLength(1)
    expect(downsampleTimeline(points.slice(0, 5), 30)).toHaveLength(5)
  })

  it('nettoie et borne la légende', () => {
    expect(normalizeFeedCaption('  Grosse \n séance  ')).toBe('Grosse séance')
    expect(normalizeFeedCaption('a'.repeat(300))).toHaveLength(FEED_CAPTION_MAX_LENGTH)
  })

  it('une publication photo sans photo retombe sur les jauges', () => {
    expect(resolveFeedPostFormat('photo', true)).toBe('photo')
    expect(resolveFeedPostFormat('photo', false)).toBe('gauges')
    expect(resolveFeedPostFormat('gauges', true)).toBe('gauges')
  })

  it('formate l’ancienneté en français', () => {
    const now = new Date('2026-12-17T12:00:00Z')
    expect(formatFeedPostAge('2026-12-17T11:59:40Z', now)).toBe('à l’instant')
    expect(formatFeedPostAge('2026-12-17T11:48:00Z', now)).toBe('il y a 12 min')
    expect(formatFeedPostAge('2026-12-17T09:00:00Z', now)).toBe('il y a 3 h')
    expect(formatFeedPostAge('2026-12-16T10:00:00Z', now)).toBe('hier')
    expect(formatFeedPostAge('2026-12-13T10:00:00Z', now)).toBe('il y a 4 j')
    expect(formatFeedPostAge('2026-11-02T10:00:00Z', now)).toMatch(/2 nov/)
  })

  it('reconnaît les rôles coach', () => {
    expect(isCoachRole('coach')).toBe(true)
    expect(isCoachRole('both')).toBe(true)
    expect(isCoachRole('athlete')).toBe(false)
    expect(isCoachRole(undefined)).toBe(false)
  })
})

describe('messages coach', () => {
  it('nettoie le message en gardant les paragraphes', () => {
    expect(normalizeCoachPostBody('  Bravo   à tous \r\n\n\n\nOn continue.  ')).toBe(
      'Bravo à tous \n\nOn continue.',
    )
    expect(normalizeCoachPostBody('a'.repeat(900))).toHaveLength(COACH_POST_MAX_LENGTH)
  })

  it('refuse un message vide', () => {
    expect(isValidCoachPostBody('   \n ')).toBe(false)
    expect(isValidCoachPostBody('Go')).toBe(true)
  })

  it('mêle séances et messages coach du plus récent au plus ancien', () => {
    const items = mergeFeedItems(
      [
        { id: 'w1', created_at: '2026-12-17T08:00:00Z' },
        { id: 'w2', created_at: '2026-12-15T08:00:00Z' },
      ],
      [{ id: 'c1', created_at: '2026-12-16T08:00:00Z' }],
    )

    expect(items.map((item) => item.id)).toEqual(['workout:w1', 'coach:c1', 'workout:w2'])
    expect(items[1].kind).toBe('coach')
    expect(mergeFeedItems([], [])).toEqual([])
  })
})
