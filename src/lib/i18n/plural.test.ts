import { describe, expect, it } from 'vitest'

import { countLabel, pluralWord } from './plural'

describe('pluralWord', () => {
  it('garde le singulier pour 0 et 1 (règle française)', () => {
    expect(pluralWord(0, 'séance')).toBe('séance')
    expect(pluralWord(1, 'séance')).toBe('séance')
  })

  it('accorde au pluriel à partir de 2, avec forme irrégulière possible', () => {
    expect(pluralWord(2, 'séance')).toBe('séances')
    expect(pluralWord(3, 'archivée masquée', 'archivées masquées')).toBe('archivées masquées')
  })
})

describe('countLabel', () => {
  it('préfixe le nombre formaté en français', () => {
    expect(countLabel(1, 'exercice')).toBe('1 exercice')
    expect(countLabel(4, 'exercice')).toBe('4 exercices')
    expect(countLabel(1250, 'série').replace(/\s/g, ' ')).toBe('1 250 séries')
  })
})
