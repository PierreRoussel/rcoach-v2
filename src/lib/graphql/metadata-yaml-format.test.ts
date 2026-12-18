import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '../../..')
const METADATA = join(ROOT, 'nhost/metadata')

function yamlFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return yamlFiles(path)
    return name.endsWith('.yaml') ? [path] : []
  })
}

describe('métadonnées Hasura', () => {
  // La CLI Hasura du déploiement Nhost échoue sur un fichier dont la première ligne est un
  // commentaire (« cue: marshal error: expected 'EOF', found '}' ») : les métadonnées ne sont
  // plus appliquées du tout. Un commentaire après la première clé passe.
  it("aucun fichier ne commence par un commentaire", () => {
    const offenders = yamlFiles(METADATA)
      .filter((path) => readFileSync(path, 'utf8').trimStart().startsWith('#'))
      .map((path) => relative(ROOT, path).replaceAll('\\', '/'))
    expect(offenders).toEqual([])
  })
})
