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
  // La CLI Hasura v2.48 du déploiement Nhost échoue sur un commentaire placé dans la liste
  // d'un opérateur de filtre (« cue: marshal error: expected 'EOF', found '}' ») et n'applique
  // alors aucune métadonnée (cas réel : `_in` de public_foods.yaml, 18/12/2026, reproduit avec
  // la CLI v2.48.10). Mettre le commentaire au-dessus de la condition.
  it('aucun commentaire dans la liste d’un opérateur de filtre', () => {
    const indent = (line: string) => line.length - line.trimStart().length
    const offenders: string[] = []
    for (const path of yamlFiles(METADATA)) {
      const lines = readFileSync(path, 'utf8').replace(/\r/g, '').split('\n')
      lines.forEach((line, index) => {
        if (!line.trimStart().startsWith('#')) return
        let parent = index - 1
        while (parent >= 0 && (!lines[parent].trim() || lines[parent].trimStart().startsWith('#') || indent(lines[parent]) >= indent(line))) parent--
        if (parent >= 0 && /^\s*_(n?in|has_keys_any|has_keys_all)\s*:\s*$/.test(lines[parent])) {
          offenders.push(`${relative(ROOT, path).replaceAll('\\', '/')}:${index + 1}`)
        }
      })
    }
    expect(offenders).toEqual([])
  })
})
