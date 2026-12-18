import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { blogContentManifest } from '@/lib/seo/blog-content.manifest'

/**
 * Articles du blog destinés aux coachs : résumé citable en tête, FAQ du JSON-LD
 * aussi visible dans la page, maillage vers l’aide coach et couverture générée.
 */
const ROOT = process.cwd()
const COACH_SLUGS = [
  'suivre-adherence-clients-coaching-distance',
  'bilan-hebdomadaire-coaching-sportif',
  'coach-sportif-nutrition-limites-legales',
]

function read(slug: string) {
  const raw = readFileSync(join(ROOT, 'src/content/blog', `${slug}.mdx`), 'utf8').replace(/\r\n/g, '\n')
  const body = raw.replace(/^export const meta = \{[\s\S]*?\n\}\s*/m, '')
  const questions = [...raw.matchAll(/question:\s*'([^']+)'/g)].map((match) => match[1] ?? '')
  return { raw, body, questions }
}

describe.each(COACH_SLUGS)('article coach %s', (slug) => {
  const { raw, body, questions } = read(slug)

  it('commence par un résumé « En bref » citable', () => {
    expect(body.startsWith('**En bref :**')).toBe(true)
  })

  it('rend visibles toutes les questions de la FAQ (JSON-LD FAQPage)', () => {
    expect(questions.length).toBeGreaterThanOrEqual(3)
    expect(body).toMatch(/^## Questions fréquentes$/m)
    for (const question of questions) {
      expect(body, question).toContain(`### ${question}`)
    }
  })

  it('cite ses sources et renvoie vers l’aide coach, la page coachs et d’autres articles', () => {
    expect(body).toMatch(/^## Sources$/m)
    expect(body).toMatch(/\]\(\/help\/coach\/[a-z-]+\)/)
    expect(body).toContain('](/pour-les-coachs)')
    expect(body).toMatch(/\]\(\/blog\/[a-z0-9-]+\)/)
  })

  it('a sa couverture, son entrée de manifeste et des articles liés existants', () => {
    expect(existsSync(join(ROOT, 'public/blog/covers', `${slug}.webp`))).toBe(true)
    expect(blogContentManifest[slug]?.headings.length).toBeGreaterThan(3)
    const related = /relatedSlugs:\s*\[([^\]]*)\]/.exec(raw)?.[1] ?? ''
    const slugs = [...related.matchAll(/'([^']+)'/g)].map((match) => match[1] ?? '')
    expect(slugs).toHaveLength(3)
    for (const relatedSlug of slugs) {
      expect(existsSync(join(ROOT, 'src/content/blog', `${relatedSlug}.mdx`)), relatedSlug).toBe(true)
    }
  })
})
