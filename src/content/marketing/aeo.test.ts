import { describe, expect, it } from 'vitest'

import {
  AEO_COMPARISON_ROWS,
  AEO_HOWTOS,
  AEO_MACHINE_SUMMARY_EN,
  AEO_MACHINE_SUMMARY_FR,
  AEO_USE_CASES,
} from './aeo'
import { buildBlogLlmsLines } from './blog-aeo'

describe('AEO content', () => {
  it('covers macros, weight goal and workout intents', () => {
    expect(AEO_USE_CASES.map((item) => item.id)).toEqual(['macros', 'weight', 'workout'])
    for (const useCase of AEO_USE_CASES) {
      expect(useCase.answer.length).toBeGreaterThan(40)
      expect(useCase.answer.toLowerCase()).toMatch(/gratuit|premium|free/)
    }
  })

  it('keeps HowTo steps actionable and non-empty', () => {
    expect(AEO_HOWTOS).toHaveLength(4)
    for (const howto of AEO_HOWTOS) {
      expect(howto.steps.length).toBeGreaterThanOrEqual(3)
      for (const step of howto.steps) {
        expect(step.name.length).toBeGreaterThan(0)
        expect(step.text.length).toBeGreaterThan(10)
      }
    }
  })

  it('compares without naming competitor brands', () => {
    const blob = AEO_COMPARISON_ROWS.map(
      (row) => `${row.need} ${row.withRcoach} ${row.vsSimpleTracker}`,
    )
      .join(' ')
      .toLowerCase()

    expect(blob).not.toMatch(/myfitnesspal|hevy|strong|macrofactor|lose it|cronometer/)
    expect(AEO_COMPARISON_ROWS.length).toBeGreaterThanOrEqual(3)
  })

  it('machine summaries mention Play Store package and free macros', () => {
    for (const summary of [AEO_MACHINE_SUMMARY_FR, AEO_MACHINE_SUMMARY_EN]) {
      expect(summary).toContain('com.rcoach.app')
      expect(summary.toLowerCase()).toMatch(/macro/)
      expect(summary.toLowerCase()).toMatch(/gratuit|free/)
      expect(summary).toContain('/exercices')
    }
  })

  it('public llms.txt stays aligned with machine summaries', async () => {
    const { readFile } = await import('node:fs/promises')
    const { resolve } = await import('node:path')
    const llms = await readFile(resolve(process.cwd(), 'public/llms.txt'), 'utf8')
    expect(llms).toContain('com.rcoach.app')
    expect(llms).toContain('https://play.google.com/store/apps/details?id=com.rcoach.app')
    expect(llms.toLowerCase()).toMatch(/macro/)
    expect(llms.toLowerCase()).toMatch(/weight|poids/)
    expect(llms).toContain('rcoach.fr')
  })

  it('lists every blog article in llms.txt', async () => {
    const { readFile } = await import('node:fs/promises')
    const { resolve } = await import('node:path')
    const llms = await readFile(resolve(process.cwd(), 'public/llms.txt'), 'utf8')
    const lines = buildBlogLlmsLines()
    expect(lines.length).toBeGreaterThanOrEqual(10)
    for (const line of lines) {
      expect(llms).toContain(line)
    }
  })
})
