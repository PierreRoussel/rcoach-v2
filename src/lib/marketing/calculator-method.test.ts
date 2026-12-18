import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { CALCULATOR_TOOLS } from '@/content/marketing/calculators'
import { activityMultiplierRows, buildCalculatorExample } from '@/lib/marketing/calculator-method'

/** Espaces insécables (séparateur de milliers fr-FR) ramenés à une espace simple. */
function plain(text: string) {
  return text.replace(/[\u00a0\u202f]/g, ' ')
}

describe('calculator method section', () => {
  it('lists the five activity multipliers used by the DEJ', () => {
    expect(activityMultiplierRows().map((row) => [row.label, row.multiplier])).toEqual([
      ['Sédentaire', '1,2'],
      ['Léger', '1,375'],
      ['Modéré', '1,55'],
      ['Actif', '1,725'],
      ['Très actif', '1,9'],
    ])
  })

  it('computes the BMR example with Mifflin-St Jeor', () => {
    const example = buildCalculatorExample('bmr', { sex: 'male', age: 30, heightCm: 175, weightKg: 75 })
    expect(plain(example.result)).toBe('1 699 kcal/jour')
    expect(plain(example.steps.join('\n'))).toContain('750 + 1 093,75 − 150 + 5 = 1 698,75 kcal')
  })

  it('uses −161 for women', () => {
    const example = buildCalculatorExample('bmr', { sex: 'female', age: 30, heightCm: 165, weightKg: 60 })
    expect(plain(example.result)).toBe('1 320 kcal/jour')
    expect(example.steps.join('\n')).toContain('− 161')
  })

  it('multiplies the unrounded BMR by the activity factor for the DEJ', () => {
    const example = buildCalculatorExample('dej', {
      sex: 'male',
      age: 30,
      heightCm: 175,
      weightKg: 75,
      activityLevel: 'moderate',
    })
    expect(plain(example.result)).toBe('2 633 kcal/jour')
    expect(plain(example.steps.join('\n'))).toContain('1 698,75 × 1,55')
    expect(example.profile).toContain('Modéré')
  })

  it('computes the body fat example with Deurenberg', () => {
    const example = buildCalculatorExample('img', { sex: 'male', age: 30, heightCm: 175, weightKg: 75 })
    expect(plain(example.result)).toBe('20 %')
    expect(example.steps[0]).toContain('24,49')
  })

  it('gives every tool a method, at least four FAQ entries and existing internal links', () => {
    const root = process.cwd()
    for (const tool of CALCULATOR_TOOLS) {
      expect(tool.method.formulas.length).toBeGreaterThan(0)
      expect(tool.method.limits.length).toBeGreaterThanOrEqual(2)
      expect(tool.faq.length).toBeGreaterThanOrEqual(4)
      for (const link of tool.method.related) {
        const blog = /^\/blog\/(.+)$/.exec(link.to)
        if (blog) {
          expect(existsSync(join(root, 'src/content/blog', `${blog[1]}.mdx`)), link.to).toBe(true)
        }
        const help = /^\/help\/(athlete|coach)\/(.+)$/.exec(link.to)
        if (help) {
          expect(existsSync(join(root, 'src/content/help', help[1], `${help[2]}.mdx`)), link.to).toBe(true)
        }
      }
    }
  })

  it('links every calculator to the two other ones', () => {
    for (const tool of CALCULATOR_TOOLS) {
      const targets = tool.method.related.map((link) => link.to)
      for (const other of CALCULATOR_TOOLS.filter((candidate) => candidate.id !== tool.id)) {
        expect(targets, `${tool.id} → ${other.id}`).toContain(other.path)
      }
    }
  })
})
