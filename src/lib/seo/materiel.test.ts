import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const root = process.cwd()
const require = createRequire(import.meta.url)
const { Calc } = require(path.join(root, 'scripts/materiel/calc.cjs'))
const racks = JSON.parse(fs.readFileSync(path.join(root, 'scripts/materiel/racks.json'), 'utf8'))
const html = fs.readFileSync(path.join(root, 'public/materiel/index.html'), 'utf8')

const verdict = (id: string, plafond: number, largeur?: number) =>
  Calc.verdict(
    racks.find((rack: { id: string }) => rack.id === id),
    { plafond, largeur, barre: 220 },
  )

describe('calculateur rack et plafond', () => {
  it('retrouve à 1 cm près le conseil Decathlon (barre à 219 cm, plafond de 250 cm)', () => {
    expect(Calc.traction({ traction: true, barre: 219, h: 216 })).toBe(249)
  })

  it('sépare « rentre » et « tractions possibles »', () => {
    expect(verdict('atx-prx-510', 197).pose).toBe(false)
    expect(verdict('atx-prx-510', 198)).toMatchObject({ pose: true, traction: false })
    expect(verdict('atx-prx-510', 225).traction).toBe(true)
    expect(verdict('atx-prx-510', 240, 299).largeur).toBe(false)
  })

  it('publie une page complète sans JavaScript, avec chaque source', () => {
    for (const rack of racks) {
      expect(html).toContain(rack.nom)
      expect(html).toContain(`data-id="${rack.id}"`)
    }
    expect(html).toContain('href="https://rcoach.fr/materiel/"')
  })

  it('signale tout lien affilié', () => {
    const affiliate = html.match(/rel="sponsored/g)?.length ?? 0
    expect(html.includes('<strong>Publicité')).toBe(affiliate > 0)
  })
})
