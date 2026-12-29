import { describe, expect, it } from 'vitest'

import { drawTrack, hideEnds, segmentLength, trackLength } from '@/lib/activity/gps/drawing'
import { distanceBetween, type LatLng, type TrackSegment } from '@/lib/activity/gps/track'

const DEGREE = 1 / 111_195.08
const at = (north: number, east = 0): LatLng => ({ lat: north * DEGREE, lng: east * DEGREE })
const line = (from: number, to: number, east = 0): TrackSegment => ({
  points: Array.from({ length: Math.abs(to - from) / 10 + 1 }, (_, index) => at(from + Math.sign(to - from) * index * 10, east)),
})

describe('tracé partagé', () => {
  it('retire 200 m à chaque bout', () => {
    const visible = hideEnds([line(0, 2_000)])!
    expect(trackLength(visible)).toBeCloseTo(1_600, -1)
  })

  it('cache aussi les autres passages devant le départ', () => {
    // Boucle : 600 m aller, retour devant chez soi, 1 500 m de l'autre côté.
    const segments = [line(0, 600), line(600, -1_500)]
    const visible = hideEnds(segments)!
    const home = at(0)
    for (const point of visible.flatMap(({ points }) => points)) {
      expect(distanceBetween(point, home)).toBeGreaterThanOrEqual(199)
    }
    expect(visible.every(({ points }) => segmentLength(points) > 0)).toBe(true)
  })

  it('ne montre rien d’une sortie trop courte, ni d’un tour qui reste près du départ', () => {
    expect(hideEnds([line(0, 900)])).toBeNull()
    expect(hideEnds([line(0, 150), line(150, 0), line(0, 150), line(150, 0), line(0, 150), line(150, 0), line(0, 150), line(150, 0)])).toBeNull()
    expect(hideEnds([])).toBeNull()
  })

  it('dessine dans le cadre, nord en haut, sans milliers de points', () => {
    const drawing = drawTrack([line(0, 40_000)], 320, 200)
    expect(drawing.start[1]).toBeGreaterThan(drawing.end[1])
    expect(drawing.end[1]).toBeCloseTo(12, 0)
    expect(drawing.paths[0]!.d.split('L').length).toBeLessThan(1_000)
    expect(drawing.paths[0]!.d).not.toMatch(/NaN|Infinity/)
  })

  it('accepte un tracé sans largeur', () => {
    expect(drawTrack([{ points: [at(0), at(0)] }], 320, 200).paths[0]!.d).not.toMatch(/NaN|Infinity/)
  })
})
