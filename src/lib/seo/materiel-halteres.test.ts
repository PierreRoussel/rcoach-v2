import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

import { afterAll, describe, expect, it } from 'vitest'

type Haltere = {
  id: string
  nom: string
  unite: string
  paliers: number[]
  src: string
  srcPaliers: string
  verifieLe: string
}

const root = process.cwd()
const require = createRequire(import.meta.url)
const { Halteres } = require(path.join(root, 'scripts/materiel/halteres-calc.cjs'))
const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8')
const halteres: Haltere[] = JSON.parse(read('scripts/materiel/halteres.json'))
const html = read('public/materiel/halteres-reglables.html')
const modele = (id: string) => halteres.find((haltere) => haltere.id === id)
const series = { bas: 8, haut: 12 }

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'materiel-'))
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }))

/** Lance le générateur dans un dossier temporaire, sans toucher à public/materiel. */
const build = (nom: string, liens?: Record<string, string>) => {
  const sortie = path.join(tmp, nom)
  const fichier = path.join(tmp, `${nom}.json`)
  if (liens) fs.writeFileSync(fichier, JSON.stringify(liens))
  execFileSync('node', [path.join(root, 'scripts/materiel/build.cjs')], {
    env: { ...process.env, SORTIE: sortie, LIENS: fichier },
    stdio: 'pipe',
  })
  return (page: string) => fs.readFileSync(path.join(sortie, page), 'utf8')
}

describe('calculateur haltères réglables', () => {
  it('donne les répétitions à atteindre avant de monter (Epley)', () => {
    // 16 répétitions à 10 kg et 8 à 12 kg donnent le même maximum estimé, à 1 % près.
    expect(Halteres.saut(10, 12, series)).toMatchObject({ reps: 16, etat: 'non' })
    expect(Math.abs((10 * (1 + 16 / 30)) / (12 * (1 + 8 / 30)) - 1)).toBeLessThan(0.01)
    expect(Halteres.saut(20, 22, series)).toMatchObject({ reps: 12, etat: 'oui' })
    expect(Halteres.saut(16, 18, series)).toMatchObject({ reps: 13, etat: 'moyen' })
  })

  it('calcule les modèles en livres avec leur poids réel, pas avec la molette arrondie', () => {
    const verdict = Halteres.verdict(modele('bowflex-552i'), 11, series)
    expect(verdict.a).toBeCloseTo(11.34, 2)
    expect(verdict.b).toBeCloseTo(13.61, 2)
    expect(verdict.pct).toBeCloseTo(20, 5)
  })

  it('distingue hors plage, dernier palier et palier suivant', () => {
    const kit = modele('decathlon-kit-20')
    expect(Halteres.verdict(kit, 10, series).etat).toBe('max')
    expect(Halteres.verdict(kit, 12, series).etat).toBe('depasse')
    expect(Halteres.verdict(modele('bowflex-db90'), 3, series).etat).toBe('dessous')
    expect(Halteres.aPartirDe(kit, series)).toBeNull()
    expect(Halteres.aPartirDe(modele('nuobell-232'), series)).toBe(14)
  })
})

describe('données et page haltères', () => {
  it('a des paliers croissants, des bornes plausibles, une source et une date', () => {
    for (const haltere of halteres) {
      const kg: number[] = Halteres.kg(haltere)
      expect(['kg', 'lb']).toContain(haltere.unite)
      expect(kg.every((palier, i) => i === 0 || palier > kg[i - 1])).toBe(true)
      expect(kg[0]).toBeGreaterThanOrEqual(1)
      expect(kg[kg.length - 1]).toBeLessThanOrEqual(60)
      expect(haltere.src).toMatch(/^https:\/\//)
      expect(haltere.srcPaliers).toMatch(/^https:\/\//)
      expect(haltere.verifieLe).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    }
  })

  it('publie une page complète sans JavaScript, sans prix, avec chaque source', () => {
    for (const haltere of halteres) {
      expect(html).toContain(`data-id="${haltere.id}"`)
      expect(html).toContain(`href="${haltere.srcPaliers}"`)
    }
    expect(html.match(/<h1>/g)).toHaveLength(1)
    expect(html).toContain('href="https://rcoach.fr/materiel/halteres-reglables"')
    expect(html).toMatch(/10,2 → 11,3\skg/)
    expect(html).not.toMatch(/\d\s*€/)
    expect(read('public/materiel/sitemap.xml')).toContain('/materiel/halteres-reglables</loc>')
  })
})

describe('générateur des pages matériel', () => {
  it.skipIf(fs.existsSync(path.join(root, 'scripts/materiel/liens.json')))(
    'reproduit exactement les fichiers versionnés',
    () => {
      const page = build('sans-lien')
      const publies = fs.readdirSync(path.join(root, 'public/materiel')).sort()
      expect(fs.readdirSync(path.join(tmp, 'sans-lien')).sort()).toEqual(publies)
      for (const fichier of publies) {
        expect(page(fichier) === read(`public/materiel/${fichier}`), fichier).toBe(true)
      }
    },
  )

  it('affiche « Publicité » seulement sur la page qui porte un lien affilié', () => {
    const page = build('avec-lien', { 'nuobell-232': 'https://example.com/nuobell' })
    expect(page('halteres-reglables.html')).toContain('<strong>Publicité')
    expect(page('halteres-reglables.html')).toContain('rel="sponsored nofollow noopener"')
    expect(page('index.html')).not.toContain('<strong>Publicité')
    expect(page('transparence.html')).toContain('Certains liens nous rapportent une commission')
    expect(html).not.toContain('sponsored')
  })

  it('refuse un identifiant inconnu ou une adresse qui n’est pas en https', () => {
    expect(() => build('inconnu', { 'pas-un-modele': 'https://example.com' })).toThrow(/inconnu/)
    expect(() => build('http', { 'nuobell-232': 'http://example.com' })).toThrow(/https/)
  })
})
