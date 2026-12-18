import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Garde-fou SPEC-LEGAL-004 (règlement CE 1924/2006, exercice illégal de la
 * médecine) : aucune allégation santé ou médicale dans les textes de l'app, du
 * site, de l'aide, du blog et de la fiche Play. Les mentions qui nient
 * (« pas un avis médical », « n'est pas un dispositif médical ») sont admises.
 */
const ROOT = process.cwd()

const SCANNED: Array<{ dir: string; ext: RegExp }> = [
  { dir: 'src/content/marketing', ext: /\.tsx?$/ },
  { dir: 'src/content/blog', ext: /\.mdx$/ },
  { dir: 'src/content/help', ext: /\.mdx$/ },
  { dir: 'src/components', ext: /\.tsx?$/ },
  { dir: 'src/routes', ext: /\.tsx?$/ },
  { dir: 'src/lib', ext: /\.tsx?$/ },
  { dir: 'assets/play-store', ext: /\.(md|txt)$/ },
  { dir: 'public', ext: /^llms.*\.txt$/ },
]

function listFiles(dir: string, ext: RegExp): string[] {
  const abs = join(ROOT, dir)
  if (!existsSync(abs)) return []
  return readdirSync(abs, { withFileTypes: true }).flatMap((entry) => {
    const path = join(abs, entry.name)
    if (entry.isDirectory()) return listFiles(relative(ROOT, path), ext)
    if (!ext.test(entry.name)) return []
    if (/\.(test|spec|stories|gen)\.tsx?$/.test(entry.name)) return []
    return [path]
  })
}

/** Négations admises : « pas un avis médical », « sans imagerie médicale »… */
const ALLOWED_NEGATION = /\b(?:pas|ni|sans|aucun|aucune|ne remplace pas)\b[^.;:!?]{0,40}?médica\w*/gi

const RULES: Array<{ name: string; pattern: RegExp }> = [
  { name: 'soigner', pattern: /\bsoign(?:er|e|ez|ons|ent)\b/i },
  { name: 'guérir', pattern: /\bguéri(?:r|t|ssez|ssons|ssent|son)\b/i },
  {
    name: 'traiter une maladie',
    pattern:
      /\btrait(?:er|e|ez|ement)\s+(?:l[ae]s?\s+|l’|l'|votre\s+|vos\s+|un\s+|une\s+|des\s+)?(?:maladie|pathologie|obésité|diabète|surpoids|douleur|blessure)/i,
  },
  { name: 'médical (hors négation)', pattern: /médica\w*/i },
  {
    name: 'brûle les graisses',
    pattern: /\bbrûl\w*\s+(?:les\s+|des\s+|de\s+la\s+|du\s+)?(?:graisses?|gras)\b|fat\s?burn/i,
  },
  { name: 'détox', pattern: /\bd[ée]tox/i },
  {
    name: 'résultat garanti',
    pattern:
      /\b(?:résultats?|perte de poids|minceur|efficacité)\s+garanti|\bgaranti\w*\s+(?:de\s+)?(?:perdre|maigrir|résultats?)/i,
  },
  { name: 'régime miracle', pattern: /\b(?:régime|méthode|solution|pilule|produit)s?\s+miracles?\b/i },
  {
    name: 'perte de poids chiffrée promise',
    pattern:
      /\b(?:perdez|perdre|perdu|maigrir|maigrissez|jusqu’à|jusqu'à)\s*(?:jusqu’à\s*|jusqu'à\s*)?−?\d+(?:[.,]\d+)?\s*kg\s+en\s+\d+\s*(?:jours?|semaines?|mois)\b/i,
  },
]

function isComment(line: string): boolean {
  const trimmed = line.trim()
  return trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')
}

function offendersFor(pattern: RegExp, files: string[]) {
  return files.flatMap((file) =>
    readFileSync(file, 'utf8')
      .split('\n')
      .flatMap((line, index) => {
        if (isComment(line)) return []
        const text = line.replace(ALLOWED_NEGATION, '')
        return pattern.test(text) ? [`${relative(ROOT, file)}:${index + 1}: ${line.trim()}`] : []
      }),
  )
}

describe('aucune allégation santé dans les textes (SPEC-LEGAL-004)', () => {
  const files = SCANNED.flatMap(({ dir, ext }) => listFiles(dir, ext))

  it('parcourt bien le contenu marketing, l’aide, le blog et la fiche Play', () => {
    const scanned = files.map((file) => relative(ROOT, file).replace(/\\/g, '/'))
    expect(scanned.some((file) => file.startsWith('src/content/marketing/'))).toBe(true)
    expect(scanned.some((file) => file.startsWith('src/content/blog/'))).toBe(true)
    expect(scanned.some((file) => file.startsWith('src/content/help/'))).toBe(true)
    expect(scanned.some((file) => file.startsWith('assets/play-store/'))).toBe(true)
  })

  it.each(RULES)('aucun terme « $name »', ({ pattern }) => {
    expect(offendersFor(pattern, files)).toEqual([])
  })

  it('détecte bien les allégations et admet les négations', () => {
    const claims = [
      'Ce programme brûle les graisses en dormant.',
      'Une cure détox de 7 jours.',
      'Résultats garantis dès la première semaine.',
      'Perdez 5 kg en 2 semaines.',
      'Notre méthode soigne le diabète.',
      'Un suivi médical personnalisé.',
      'Le régime miracle.',
    ]
    for (const claim of claims) {
      const text = claim.replace(ALLOWED_NEGATION, '')
      expect(RULES.some(({ pattern }) => pattern.test(text)), claim).toBe(true)
    }
    const allowed = [
      'RCoach n’est pas un dispositif médical.',
      'C’est une estimation, pas un avis médical.',
      'Toute formule sans imagerie médicale reste approximative.',
      'Estimation des calories brûlées au repos.',
      'Si vous perdez 0,5 kg par semaine en mangeant 2 000 kcal.',
      'Les données de santé sont traitées avec votre consentement.',
    ]
    for (const text of allowed) {
      const stripped = text.replace(ALLOWED_NEGATION, '')
      expect(RULES.some(({ pattern }) => pattern.test(stripped)), text).toBe(false)
    }
  })
})
