import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

// Garde-fou typographique sur les libellés de l'UI : pas de « séance(s) »
// (utiliser countLabel / pluralWord), pas de « ... » en fin de libellé (« … »),
// pas de mots courants sans leurs accents.
const SRC_DIR = join(process.cwd(), 'src')

function listSourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return listSourceFiles(path)
    if (!/\.(ts|tsx)$/.test(entry.name)) return []
    if (/\.(test|spec|stories|gen)\.tsx?$/.test(entry.name)) return []
    return [path]
  })
}

const RULES: Array<{ name: string; pattern: RegExp }> = [
  {
    name: 'pluriel « (s) » (utiliser countLabel / pluralWord)',
    // Mot entièrement en minuscules : exclut les appels comme includes(s) ou isScope(s).
    pattern: /(?<![A-Za-zÀ-ÿ._$])[a-zà-ÿ]{2,}\(s\)(?!\s*(=>|\)))/,
  },
  { name: '« ... » en fin de libellé (utiliser « … »)', pattern: /[A-Za-zÀ-ÿ]\.\.\.(?=['"`<])/ },
  {
    name: 'mot sans accent',
    pattern:
      /['">`\s](Deconnexion|Parametres|Reinitialiser|Reessayer|reessayer|Selectionner|Telecharger|Echec de|deja (?:fait|utilis|enregistr))/,
  },
]

function isComment(line: string): boolean {
  const trimmed = line.trim()
  return trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')
}

describe('libellés UI en français', () => {
  const files = listSourceFiles(SRC_DIR)

  it.each(RULES)('aucun $name', ({ pattern }) => {
    const offenders = files.flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('\n')
        .flatMap((line, index) =>
          !isComment(line) && pattern.test(line)
            ? [`${relative(SRC_DIR, file)}:${index + 1}: ${line.trim()}`]
            : [],
        ),
    )
    expect(offenders).toEqual([])
  })
})
