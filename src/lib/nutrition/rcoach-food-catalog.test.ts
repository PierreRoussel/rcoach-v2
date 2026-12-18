import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { findStandardPortions } from '@/lib/nutrition/standard-portions'
import { normalizeFoodSearchQuery } from '@/lib/nutrition/food-search-tokens'

/**
 * Catalogue générique RCoach (aliments de sportifs absents de CIQUAL) : les migrations
 * sont lues telles quelles. Vérifie qu'elles restent additives et que le seed est cohérent
 * (unicité, énergie ≈ 4P + 4G + 9L, portions alignées sur standard-portions).
 */
const MIGRATIONS = {
  enum: '1766209100000_food_source_rcoach',
  schema: '1766209100001_rcoach_foods_catalog',
  seed: '1766209100002_rcoach_foods_seed',
} as const

function migrationPath(name: string, kind: 'up' | 'down') {
  return fileURLToPath(
    new URL(`../../../nhost/migrations/default/${name}/${kind}.sql`, import.meta.url),
  )
}

function readMigration(name: string, kind: 'up' | 'down' = 'up') {
  return readFileSync(migrationPath(name, kind), 'utf8').replace(/\r\n/g, '\n')
}

/** SQL sans commentaires `--` (hors chaînes) ni espaces multiples, en minuscules. */
function stripSqlComments(sql: string) {
  return sql
    .split('\n')
    .map((line) => line.replace(/--.*$/, ''))
    .join('\n')
}

function normalizeSql(sql: string) {
  return stripSqlComments(sql).replace(/\s+/g, ' ').trim().toLowerCase()
}

type SeedRow = {
  slug: string
  name: string
  calories: number
  proteinG: number
  carbsG: number
  fatG: number
  sugarG: number
  saturatedFatG: number
  saltG: number
  servingSizeG: number
  servingLabel: string
}

/** Lit les tuples `( 'slug', 'nom', 390, … )` du bloc VALUES du seed. */
function parseSeedRows(sql: string): SeedRow[] {
  const start = sql.indexOf('VALUES')
  const end = sql.indexOf(') AS v(')
  const block = stripSqlComments(sql.slice(start + 'VALUES'.length, end + 1))
  const rows: string[][] = []
  let current: string[] | null = null
  let token = ''
  let inString = false

  for (let index = 0; index < block.length; index += 1) {
    const char = block[index]!
    if (inString) {
      if (char === "'" && block[index + 1] === "'") {
        token += "'"
        index += 1
      } else if (char === "'") {
        inString = false
      } else {
        token += char
      }
      continue
    }

    if (char === "'") {
      inString = true
    } else if (char === '(' && !current) {
      current = []
      token = ''
    } else if (char === ',' && current) {
      current.push(token.trim())
      token = ''
    } else if (char === ')' && current) {
      current.push(token.trim())
      rows.push(current)
      current = null
    } else if (current) {
      token += char
    }
  }

  return rows.map((cells) => {
    expect(cells).toHaveLength(11)
    const [slug, name, ...rest] = cells
    const numbers = rest.slice(0, 8).map(Number)
    return {
      slug: slug!,
      name: name!,
      calories: numbers[0]!,
      proteinG: numbers[1]!,
      carbsG: numbers[2]!,
      fatG: numbers[3]!,
      sugarG: numbers[4]!,
      saturatedFatG: numbers[5]!,
      saltG: numbers[6]!,
      servingSizeG: numbers[7]!,
      servingLabel: rest[8]!,
    }
  })
}

const seedRows = parseSeedRows(readMigration(MIGRATIONS.seed))

describe('catalogue générique RCoach — seed', () => {
  it('contient 30 à 50 aliments', () => {
    expect(seedRows.length).toBeGreaterThanOrEqual(30)
    expect(seedRows.length).toBeLessThanOrEqual(50)
  })

  it('slugs et noms uniques (noms comparés repliés)', () => {
    const slugs = seedRows.map((row) => row.slug)
    expect(new Set(slugs).size).toBe(slugs.length)
    for (const slug of slugs) {
      expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    }

    const names = seedRows.map((row) => normalizeFoodSearchQuery(row.name))
    expect(new Set(names).size).toBe(names.length)
  })

  it('valeurs numériques plausibles pour 100 g', () => {
    for (const row of seedRows) {
      const values = [
        row.calories,
        row.proteinG,
        row.carbsG,
        row.fatG,
        row.sugarG,
        row.saturatedFatG,
        row.saltG,
        row.servingSizeG,
      ]
      expect(values.every((value) => Number.isFinite(value) && value >= 0), row.slug).toBe(true)
      expect(row.proteinG + row.carbsG + row.fatG, row.slug).toBeLessThanOrEqual(100)
      expect(row.sugarG, row.slug).toBeLessThanOrEqual(row.carbsG)
      expect(row.saturatedFatG, row.slug).toBeLessThanOrEqual(row.fatG)
      expect(row.calories, row.slug).toBeLessThanOrEqual(900)
    }
  })

  it('énergie ≈ 4 × protéines + 4 × glucides + 9 × lipides (± 10 %)', () => {
    for (const row of seedRows) {
      const computed = 4 * row.proteinG + 4 * row.carbsG + 9 * row.fatG
      const tolerance = Math.max(10, computed * 0.1)
      expect(Math.abs(row.calories - computed), `${row.slug} : ${row.calories} vs ${computed}`).toBeLessThanOrEqual(
        tolerance,
      )
    }
  })

  it('portion usuelle : libellé court, sans grammage (l’app affiche « dose (30 g) »)', () => {
    for (const row of seedRows) {
      expect(row.servingSizeG, row.slug).toBeGreaterThan(0)
      expect(row.servingLabel, row.slug).not.toBe('')
      expect(row.servingLabel.length, row.slug).toBeLessThanOrEqual(20)
      expect(row.servingLabel, row.slug).not.toMatch(/\(|\d+\s*g\b/)
    }
  })

  it('portion alignée sur standard-portions quand une règle reconnaît le nom', () => {
    for (const row of seedRows) {
      const standard = findStandardPortions({ name: row.name, serving_size_g: 100, serving_label: '100 g' })
      if (standard.length === 0) {
        continue
      }
      expect(
        standard.map((portion) => portion.sizeG),
        `${row.slug} (${row.servingSizeG} g)`,
      ).toContain(row.servingSizeG)
    }
  })

  it('noms génériques sans marque, whey trouvable par son nom', () => {
    expect(seedRows.some((row) => /\bwhey\b/i.test(row.name))).toBe(true)
    for (const row of seedRows) {
      expect(row.name, row.slug).not.toMatch(/[®™]/)
    }
  })
})

describe('catalogue générique RCoach — migrations additives', () => {
  const allNames = Object.values(MIGRATIONS)

  it('chaque migration a un up et un down', () => {
    for (const name of allNames) {
      expect(existsSync(migrationPath(name, 'up')), name).toBe(true)
      expect(existsSync(migrationPath(name, 'down')), name).toBe(true)
    }
  })

  it('la valeur d’enum est ajoutée seule, avec IF NOT EXISTS', () => {
    expect(normalizeSql(readMigration(MIGRATIONS.enum))).toBe(
      "alter type public.food_source add value if not exists 'rcoach';",
    )
    for (const name of [MIGRATIONS.schema, MIGRATIONS.seed]) {
      expect(normalizeSql(readMigration(name))).not.toContain('alter type')
    }
  })

  it('aucune opération destructive dans les up', () => {
    for (const name of allNames) {
      const sql = normalizeSql(readMigration(name))
      expect(sql, name).not.toMatch(/\bdrop (table|column|type|function|index|schema)\b/)
      expect(sql, name).not.toMatch(/\balter column\b/)
      expect(sql, name).not.toMatch(/\b(truncate|delete from|update public)\b/)
      expect(sql, name).not.toMatch(/\brename\b/)
    }
  })

  it('schéma : colonne nullable, index idempotents, contrainte seulement élargie', () => {
    const sql = normalizeSql(readMigration(MIGRATIONS.schema))
    expect(sql).toContain('add column if not exists catalog_slug text;')
    expect(sql).not.toMatch(/catalog_slug text not null/)

    const creates = sql.match(/create (unique )?index [a-z_ ]+/g) ?? []
    expect(creates.length).toBeGreaterThan(0)
    for (const statement of creates) {
      expect(statement).toMatch(/index if not exists/)
    }

    // Seul DROP toléré : la contrainte d'identité, recréée sous le même nom juste après,
    // avec toutes les branches précédentes (1765680000000) + la branche rcoach.
    const drops = sql.match(/drop [a-z]+ (if exists )?[a-z_]+/g) ?? []
    expect(drops).toEqual(['drop constraint if exists foods_source_identity_check'])
    const added = sql.slice(sql.indexOf('add constraint foods_source_identity_check'))
    for (const branch of [
      "(source = 'user')",
      "( source = 'open_food_facts' and user_id is null )",
      "( source = 'ciqual' and user_id is null and ciqual_code is not null )",
      "( source = 'rcoach' and user_id is null and catalog_slug is not null )",
    ]) {
      expect(added).toContain(branch)
    }
  })

  it('seed : insertion seule, idempotente, sans identifiant utilisateur', () => {
    const sql = normalizeSql(readMigration(MIGRATIONS.seed))
    expect(sql.match(/\binsert into\b/g)).toHaveLength(1)
    expect(sql).toContain('insert into public.foods')
    expect(sql).toMatch(/on conflict \(catalog_slug\) where catalog_slug is not null do nothing;$/)
    expect(sql).toContain("'rcoach'::public.food_source, null::uuid")
  })
})
