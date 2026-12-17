import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Hasura refuse d'appliquer les migrations si deux dossiers partagent la même
// version : le déploiement échoue alors sur main. On le bloque dès la CI.
const MIGRATIONS_DIR = join(process.cwd(), 'nhost/migrations/default')

describe('nhost migrations', () => {
  const dirs = readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)

  it('ont toutes un nom au format <version>_<nom>', () => {
    const invalid = dirs.filter((name) => !/^\d{13}_[a-z0-9_]+$/.test(name))
    expect(invalid).toEqual([])
  })

  it("n'ont jamais deux fois la même version", () => {
    const byVersion = new Map<string, string[]>()
    for (const name of dirs) {
      const version = name.split('_')[0]
      byVersion.set(version, [...(byVersion.get(version) ?? []), name])
    }
    const duplicates = [...byVersion.values()].filter((names) => names.length > 1)
    expect(duplicates).toEqual([])
  })
})
