import { describe, expect, it } from 'vitest'

import {
  parseProgramDayIso,
  resolveProgramImportSlot,
  toProgramDayIso,
} from '@/lib/coach/program-session-import'
import {
  DEFAULT_IMPORT_SCOPE,
  isImportDraftForScope,
  programDayImportScope,
} from '@/lib/session-import/import-scope'

describe('parseProgramDayIso', () => {
  it('accepte un jour valide et rejette le reste', () => {
    expect(parseProgramDayIso('2026-03-04')).toBe('2026-03-04')
    expect(parseProgramDayIso('2026-02-30')).toBeNull()
    expect(parseProgramDayIso('04/03/2026')).toBeNull()
    expect(parseProgramDayIso(undefined)).toBeNull()
  })

  it('fait l’aller-retour avec toProgramDayIso', () => {
    expect(toProgramDayIso(new Date(2026, 2, 4, 23, 30))).toBe('2026-03-04')
  })
})

describe('resolveProgramImportSlot', () => {
  // 2026-03-02 est un lundi.
  it('calcule semaine et jour depuis le début du programme', () => {
    expect(resolveProgramImportSlot('2026-03-02', 4, '2026-03-02')).toEqual({ weekIndex: 0, dayOfWeek: 0 })
    expect(resolveProgramImportSlot('2026-03-02', 4, '2026-03-11')).toEqual({ weekIndex: 1, dayOfWeek: 2 })
  })

  it('refuse un jour hors programme ou invalide', () => {
    expect(resolveProgramImportSlot('2026-03-02', 2, '2026-03-16')).toBeNull()
    expect(resolveProgramImportSlot('2026-03-02', 2, '2026-03-01')).toBeNull()
    expect(resolveProgramImportSlot('2026-03-02', 2, 'demain')).toBeNull()
  })
})

describe('isImportDraftForScope', () => {
  const scope = programDayImportScope('p1', '2026-03-04')

  it('ne reprend un brouillon que dans son contexte', () => {
    expect(isImportDraftForScope({ scope }, scope)).toBe(true)
    expect(isImportDraftForScope({ scope }, DEFAULT_IMPORT_SCOPE)).toBe(false)
    expect(isImportDraftForScope({ scope: programDayImportScope('p1', '2026-03-05') }, scope)).toBe(false)
  })

  it('rattache les anciens brouillons sans scope à l’app', () => {
    expect(isImportDraftForScope({}, DEFAULT_IMPORT_SCOPE)).toBe(true)
    expect(isImportDraftForScope(null, scope)).toBe(false)
  })
})
