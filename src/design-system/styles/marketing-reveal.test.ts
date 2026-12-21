import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

describe('marketing reveal animation', () => {
  it('never hides content before it appears (opacity stays readable)', () => {
    const css = fs.readFileSync(path.resolve(__dirname, 'marketing.css'), 'utf8')
    const block = /\.mkt-reveal\s*\{([^}]*)\}/.exec(css)?.[1] ?? ''
    const opacity = Number(/opacity:\s*([\d.]+)/.exec(block)?.[1])
    expect(opacity).toBeGreaterThanOrEqual(0.8)
  })
})
