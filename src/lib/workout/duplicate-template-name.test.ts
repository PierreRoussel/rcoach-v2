import { describe, expect, it } from 'vitest'

import { buildDuplicateTemplateName } from '@/lib/workout/duplicate-template-name'

describe('buildDuplicateTemplateName', () => {
  it('appends (copie) to a normal title', () => {
    expect(buildDuplicateTemplateName('Full body')).toBe('Full body (copie)')
  })

  it('trims whitespace before appending', () => {
    expect(buildDuplicateTemplateName('  Push  ')).toBe('Push (copie)')
  })

  it('does not stack the suffix', () => {
    expect(buildDuplicateTemplateName('Push (copie)')).toBe('Push (copie)')
  })

  it('falls back when the title is empty', () => {
    expect(buildDuplicateTemplateName('   ')).toBe('Séance (copie)')
  })
})
