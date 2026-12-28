/** Helpers purs de `scripts/replay-migrations.mjs`, testés par src/lib/ci/migration-replay.test.ts. */

/** Version d'un dossier `<version>_<nom>` : Hasura applique par ordre numérique, pas alphabétique. */
export function versionOf(name) {
  return Number(name.split('_')[0])
}

const PERMISSION_KINDS = ['select_permissions', 'insert_permissions', 'update_permissions', 'delete_permissions']

/**
 * Tables, colonnes et fonctions publiques citées par la metadata mais absentes du schéma.
 * `schema.columns` : `schema.table.colonne` ; `schema.functions` : `schema.fonction`.
 * Les tables gérées par Nhost (`auth`, `storage`) sont ignorées.
 */
export function missingReferences({ tables, functions }, schema) {
  const columns = new Set(schema.columns)
  const knownTables = new Set(schema.columns.map((column) => column.slice(0, column.lastIndexOf('.'))))
  const knownFunctions = new Set(schema.functions)
  const missing = []

  for (const entry of tables) {
    if (entry.table.schema !== 'public') continue
    const table = `public.${entry.table.name}`
    if (!knownTables.has(table)) {
      missing.push(`table ${table}`)
      continue
    }
    for (const kind of PERMISSION_KINDS) {
      for (const { role, permission } of entry[kind] ?? []) {
        const cited = [
          ...(Array.isArray(permission.columns) ? permission.columns : []),
          ...Object.keys(permission.set ?? {}),
        ]
        for (const column of cited) {
          if (!columns.has(`${table}.${column}`)) missing.push(`${table}.${column} (${kind}, rôle ${role})`)
        }
      }
    }
    for (const { name, using } of entry.object_relationships ?? []) {
      const key = using.foreign_key_constraint_on
      if (typeof key === 'string' && !columns.has(`${table}.${key}`)) {
        missing.push(`${table}.${key} (relation ${name})`)
      }
    }
    for (const { name, using } of entry.array_relationships ?? []) {
      const key = using.foreign_key_constraint_on
      if (key?.column && key.table.schema === 'public' && !columns.has(`public.${key.table.name}.${key.column}`)) {
        missing.push(`public.${key.table.name}.${key.column} (relation ${table}.${name})`)
      }
    }
    for (const field of entry.computed_fields ?? []) {
      const fn = field.definition.function
      if (!knownFunctions.has(`${fn.schema}.${fn.name}`)) missing.push(`fonction ${fn.schema}.${fn.name}`)
    }
  }
  for (const entry of functions) {
    const name = `${entry.function.schema}.${entry.function.name}`
    if (!knownFunctions.has(name)) missing.push(`fonction ${name}`)
  }
  return missing
}
