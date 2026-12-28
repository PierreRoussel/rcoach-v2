import { describe, expect, it } from 'vitest'

import { buildCopy, copyConflicts, mergeCopy, parseCopy } from './copy-file'
import { INITIAL_PRIVATE_DATA, type PrivateData } from './private-store'

const today = '2026-12-28'
const data: PrivateData = {
  ...INITIAL_PRIVATE_DATA,
  active: true, heavy: true, estimateEnabled: false,
  periods: [{ start: '2026-11-01', end: '2026-11-05' }, { start: '2026-12-26', end: null }],
  symptoms: { '2026-12-26': ['Crampes', 'Fatigue'] },
  declared: { shortest: 26, longest: 33 },
  gapAnswers: { '2026-11-01': 'real' },
}
const text = buildCopy(data, today)
const change = (patch: object) => JSON.stringify({ ...JSON.parse(text), ...patch })

describe('copie du suivi', () => {
  it('redonne exactement le même suivi sur un téléphone vide', () => {
    const copy = parseCopy(text, today)!
    expect({ ...INITIAL_PRIVATE_DATA, ...mergeCopy(INITIAL_PRIVATE_DATA, copy, 'phone'), active: true }).toEqual(data)
  })
  it('ne contient ni compte ni forme du jour', () => {
    expect(text).not.toMatch(/user|mail|feeling|consent/i)
  })
  it.each([
    ['vide', ''],
    ['pas du JSON', 'bonjour'],
    ['autre format', change({ format: 'autre' })],
    ['version inconnue', change({ version: 2 })],
    ['date impossible', change({ periods: [{ start: '2026-02-31', end: null }] })],
    ['date future', change({ periods: [{ start: '2027-01-01', end: null }] })],
    ['fin avant début', change({ periods: [{ start: '2026-11-05', end: '2026-11-01' }] })],
    ['symptôme inconnu', change({ symptoms: { '2026-11-05': ['<script>'] } })],
    ['trop gros', change({ note: 'x'.repeat(1024 * 1024) })],
  ])('refuse un fichier %s', (_label, bad) => {
    expect(parseCopy(bad, today)).toBeNull()
  })
  it('signale les contradictions et suit le choix', () => {
    const phone = { ...data, periods: [{ start: '2026-11-02', end: '2026-11-06' }] }
    const copy = parseCopy(text, today)!
    expect(copyConflicts(phone.periods, copy.periods)).toEqual([data.periods[0]])
    expect(copyConflicts(data.periods, copy.periods)).toEqual([])
    expect(mergeCopy(phone, copy, 'phone').periods).toEqual([phone.periods[0], data.periods[1]])
    expect(mergeCopy(phone, copy, 'file').periods).toEqual(data.periods)
  })
  it('garde les réglages d’un suivi déjà actif et réunit les symptômes', () => {
    const merged = mergeCopy({ ...data, heavy: false, symptoms: { '2026-12-26': ['Rien à signaler'] } }, parseCopy(text, today)!, 'phone')
    expect(merged.heavy).toBe(false)
    expect(merged.symptoms['2026-12-26']).toEqual(['Crampes', 'Fatigue'])
  })
})
