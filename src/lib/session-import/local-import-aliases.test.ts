import { describe, expect, it } from 'vitest'

import {
  LOCAL_IMPORT_ALIASES_MAX,
  LOCAL_IMPORT_ALIASES_PREFIX,
  mergeImportAliases,
  readLocalImportAliases,
  saveLocalImportAliases,
} from '@/lib/session-import/local-import-aliases'

function memoryStore(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value)
    },
  }
}

const alias = (name: string, exerciseId: string, equipment: string | null = null) => ({
  alias_normalized: name,
  exercise_id: exerciseId,
  equipment,
})

describe('alias d’import locaux', () => {
  it('enregistre par compte et relit', () => {
    const store = memoryStore()
    saveLocalImportAliases('u1', [alias('bench press dumbbell', 'bench', 'dumbbell')], store)
    expect(readLocalImportAliases('u1', store)).toEqual([alias('bench press dumbbell', 'bench', 'dumbbell')])
    expect(readLocalImportAliases('u2', store)).toEqual([])
    expect([...store.data.keys()]).toEqual([`${LOCAL_IMPORT_ALIASES_PREFIX}u1`])
  })

  it('le dernier choix remplace le précédent', () => {
    const store = memoryStore()
    saveLocalImportAliases('u1', [alias('a', 'x'), alias('b', 'y')], store)
    saveLocalImportAliases('u1', [alias('a', 'z')], store)
    expect(readLocalImportAliases('u1', store)).toEqual([alias('b', 'y'), alias('a', 'z')])
  })

  it('borne la taille et oublie les plus anciens', () => {
    const store = memoryStore()
    const many = Array.from({ length: LOCAL_IMPORT_ALIASES_MAX + 5 }, (_, index) => alias(`n${index}`, 'x'))
    saveLocalImportAliases('u1', many, store)
    const saved = readLocalImportAliases('u1', store)
    expect(saved).toHaveLength(LOCAL_IMPORT_ALIASES_MAX)
    expect(saved[0]?.alias_normalized).toBe('n5')
  })

  it('résiste aux données corrompues et à l’absence de compte ou de stockage', () => {
    const store = memoryStore({ [`${LOCAL_IMPORT_ALIASES_PREFIX}u1`]: '{oops' })
    expect(readLocalImportAliases('u1', store)).toEqual([])
    store.data.set(`${LOCAL_IMPORT_ALIASES_PREFIX}u1`, JSON.stringify([alias('ok', 'x'), { alias_normalized: 1 }]))
    expect(readLocalImportAliases('u1', store)).toEqual([alias('ok', 'x')])
    expect(readLocalImportAliases(null, store)).toEqual([])
    expect(readLocalImportAliases('u1', null)).toEqual([])
    expect(() => saveLocalImportAliases('u1', [alias('a', 'x')], null)).not.toThrow()
  })

  it('fusionne serveur et local, le local gagne', () => {
    expect(mergeImportAliases([alias('a', 'server'), alias('b', 'server')], [alias('a', 'local')])).toEqual([
      alias('b', 'server'),
      alias('a', 'local'),
    ])
  })
})
