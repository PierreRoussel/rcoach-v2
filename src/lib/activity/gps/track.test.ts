import { readdirSync, readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { Track } from '@/lib/activity/gps/track'

const FOLDER = 'packages/capacitor-activity-tracker/vectors'
/** 1 m vers le nord, en degrés. */
const DEGREE = 1 / 111_195.08

function run(track: Track, from: number, to: number, speed = 4) {
  for (let t = from; t <= to; t += 1) track.push(`F,${t * 1_000},${48 + t * speed * DEGREE},2,5`)
}

describe('journal GPS', () => {
  it.each(readdirSync(FOLDER).filter((name) => name.endsWith('.track')))('%s : même résultat que sur Android', (name) => {
    const [header, ...lines] = readFileSync(`${FOLDER}/${name}`, 'utf8').split('\n')
    const expected = Object.fromEntries(header!.replace('# ', '').split(' ').map((pair) => pair.split('=')))
    const track = new Track(Number(expected.maxSpeed))
    for (const line of lines) track.push(line)
    expect(Math.abs(track.meters - Number(expected.meters))).toBeLessThan(0.5)
    expect(Math.abs(track.gapMeters - Number(expected.gap))).toBeLessThan(0.5)
    expect(track.laps.join('+')).toBe(expected.laps)
  })

  it('donne l’allure des 30 dernières secondes, rien à l’arrêt ni sans signal', () => {
    const track = new Track(8.4)
    track.push('R,0')
    run(track, 0, 5)
    expect(track.speed(5_000)).toBeNull()
    run(track, 6, 100)
    expect(track.speed(100_000)).toBeCloseTo(4, 0)
    expect(track.speed(111_000)).toBeNull()
    expect(track.lost(111_000)).toBe(true)
  })

  it('retrouve les mètres faits à un instant de la séance', () => {
    const track = new Track(8.4)
    track.push('R,0')
    run(track, 0, 100)
    expect(track.metersAt(50)).toBeCloseTo(200, 0)
    expect(track.metersAt(-1)).toBe(0)
    expect(track.metersAt(500)).toBeCloseTo(400, 0)
  })

  it('coupe le dessin à la pause et marque un trou de signal', () => {
    const track = new Track(8.4)
    track.push('R,0')
    run(track, 0, 20)
    run(track, 80, 100)
    track.push('P,100000')
    track.push('R,200000')
    run(track, 200, 220)
    expect(track.segments.map(({ estimated }) => Boolean(estimated))).toEqual([false, true, false, false])
  })

  it('ignore les lignes abîmées', () => {
    const track = new Track(8.4)
    for (const line of ['', 'R', 'F,1', 'F,x,48,2,5', 'R,0', 'F,1000,,2', 'Z,3']) track.push(line)
    expect(track.meters).toBe(0)
    expect(track.segments).toEqual([])
  })
})
