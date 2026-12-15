import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '../../..')
const METADATA = join(ROOT, 'nhost/metadata/databases/default')
const MIGRATIONS = join(ROOT, 'nhost/migrations/default')

function functionsExposedToPublicRole(): string[] {
  const dir = join(METADATA, 'functions')
  return readdirSync(dir)
    .filter((file) => file.startsWith('public_') && file.endsWith('.yaml'))
    .map((file) => readFileSync(join(dir, file), 'utf8'))
    .filter((content) => /^\s*-\s*role:\s*public\s*$/m.test(content))
    .map((content) => /^\s+name:\s*(\S+)/m.exec(content)?.[1])
    .filter((name): name is string => Boolean(name))
}

/** Type de retour de la dernière migration (up.sql) qui (re)crée la fonction. */
function latestReturnTable(fn: string): string | null {
  const pattern = new RegExp(
    `CREATE(?:\\s+OR\\s+REPLACE)?\\s+FUNCTION\\s+public\\.${fn}\\s*\\([\\s\\S]*?\\)\\s*RETURNS\\s+public\\.(\\w+)`,
    'gi',
  )
  let found: string | null = null
  for (const migration of readdirSync(MIGRATIONS).sort()) {
    let sql: string
    try {
      sql = readFileSync(join(MIGRATIONS, migration, 'up.sql'), 'utf8')
    } catch {
      continue
    }
    for (const match of sql.matchAll(pattern)) {
      found = match[1] ?? found
    }
  }
  return found
}

function tableHasPublicSelect(table: string): boolean {
  const content = readFileSync(
    join(METADATA, 'tables', `public_${table}.yaml`),
    'utf8',
  )
  const select = content.split(/^select_permissions:/m)[1] ?? ''
  return /^\s*-\s*role:\s*public\s*$/m.test(select.split(/^\S/m)[0] ?? '')
}

describe('fonctions Hasura exposées au rôle public', () => {
  it('inclut le catalogue public d’exercices', () => {
    expect(functionsExposedToPublicRole()).toContain('list_public_exercises')
  })

  it.each(functionsExposedToPublicRole())(
    '%s retourne une table lisible par le rôle public',
    (fn) => {
      const table = latestReturnTable(fn)
      expect(table).not.toBeNull()
      expect(tableHasPublicSelect(table!)).toBe(true)
    },
  )

  it('ne rend pas lisible anonymement le type de retour des fonctions admin', () => {
    expect(tableHasPublicSelect('graphql_jsonb_result')).toBe(false)
  })
})
