import { describe, expect, it } from 'vitest'

import { privacyPolicyDocument } from '@/content/legal/privacy'

function section(id: string) {
  const found = privacyPolicyDocument.sections.find((entry) => entry.id === id)
  if (!found) throw new Error(`section ${id} absente`)
  return found.paragraphs.join('\n')
}

describe('privacy policy — AI processing (audit P0-06)', () => {
  it('lists the AI provider among processors with purpose, data, retention and region', () => {
    const processors = section('sous-traitants')
    expect(processors).toMatch(/Anthropic/)
    expect(processors).toMatch(/import de séance/i)
    expect(processors).toMatch(/repas/i)
    expect(processors).toMatch(/États-Unis/)
    expect(processors).toMatch(/entraîner/)
    expect(processors).toMatch(/ne conserve pas les photos/)
  })

  it('declares AI inputs among collected data', () => {
    expect(section('donnees')).toMatch(/Fonctions IA/)
  })
})
