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
  // La CLI Hasura du déploiement Nhost (lecture YAML via CUE) échoue sur certains commentaires
  // (« cue: marshal error: expected 'EOF', found '}' ») et n'applique alors aucune métadonnée.
  it('aucun fichier ne commence par un commentaire', () => {
    const offenders = yamlFiles(METADATA)
      .filter((path) => readFileSync(path, 'utf8').trimStart().startsWith('#'))
      .map((path) => relative(ROOT, path).replaceAll('\\', '/'))
    expect(offenders).toEqual([])
  })

  it('aucun commentaire moins indenté que la ligne qu\'il précède', () => {
    const indent = (line: string) => line.length - line.trimStart().length
    const offenders: string[] = []
    for (const path of yamlFiles(METADATA)) {
      const lines = readFileSync(path, 'utf8').replace(/\r/g, '').split('\n')
      lines.forEach((line, index) => {
        if (!line.trimStart().startsWith('#')) return
        let next = index + 1
        while (next < lines.length && (lines[next].trimStart().startsWith('#') || !lines[next].trim())) next++
        if (next < lines.length && indent(line) < indent(lines[next])) {
          offenders.push(`${relative(ROOT, path).replaceAll('\\', '/')}:${index + 1}`)
        }
      })
    }
    expect(offenders).toEqual([])
  })
})
