/**
 * Évaluateur minimal des expressions booléennes de permissions Hasura, pour
 * tester la metadata `nhost/metadata` sans instance (audit P0-05).
 *
 * Sous-ensemble supporté : `_and`, `_or`, `_not`, `_exists`, opérateurs de
 * colonne (`_eq`, `_neq`, `_in`, `_nin`, `_is_null`, `_gt`, `_gte`, `_lt`,
 * `_lte`) et relations objet / tableau déclarées par `foreign_key_constraint_on`.
 * Utilisé uniquement par les tests (lecture de fichiers via node:fs).
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { parse } from 'yaml'

export type Row = Record<string, unknown> & { id: string }
export type FixtureDb = Record<string, Row[]>
export type BoolExp = Record<string, unknown>

type Relationship = {
  name: string
  using: {
    foreign_key_constraint_on?:
      | string
      | { column: string; table: { name: string; schema: string } }
    /** Relation sans clé étrangère (ex. vers `storage.files`) : colonne locale → colonne distante. */
    manual_configuration?: {
      column_mapping: Record<string, string>
      remote_table: { name: string; schema: string }
    }
  }
}

type PermissionEntry = {
  role: string
  permission: {
    filter?: BoolExp
    check?: BoolExp
    columns?: string[] | '*'
    set?: Record<string, string>
  }
}

export type TableMetadata = {
  table: { name: string; schema: string }
  object_relationships?: Relationship[]
  array_relationships?: Relationship[]
  select_permissions?: PermissionEntry[]
  insert_permissions?: PermissionEntry[]
  update_permissions?: PermissionEntry[]
  delete_permissions?: PermissionEntry[]
}

const TABLES_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../nhost/metadata/databases/default/tables',
)

/** Table cible d'une FK portée par la table courante (convention de nommage du schéma). */
const FK_COLUMN_TARGETS: Record<string, string> = {
  user_id: 'profiles',
  coach_id: 'profiles',
  athlete_id: 'profiles',
  requester_id: 'profiles',
  addressee_id: 'profiles',
  workout_id: 'workouts',
  workout_exercise_id: 'workout_exercises',
  program_id: 'programs',
  coach_program_id: 'programs',
  program_session_id: 'program_sessions',
  program_day_id: 'program_days',
  prescription_id: 'coach_prescriptions',
  coach_prescription_id: 'coach_prescriptions',
  prescription_exercise_id: 'coach_prescription_exercises',
  exercise_id: 'exercises',
  food_id: 'foods',
  workout_template_id: 'workout_templates',
  template_id: 'workout_templates',
}

const cache = new Map<string, TableMetadata>()

export function loadTableMetadata(table: string): TableMetadata {
  const cached = cache.get(table)
  if (cached) return cached
  // Schéma public par défaut ; `files` (storage.files) vit dans storage_files.yaml.
  const publicFile = path.join(TABLES_DIR, `public_${table}.yaml`)
  const file = fs.existsSync(publicFile) ? publicFile : path.join(TABLES_DIR, `storage_${table}.yaml`)
  const parsed = parse(fs.readFileSync(file, 'utf8')) as TableMetadata
  cache.set(table, parsed)
  return parsed
}

export function getPermission(
  table: string,
  kind: 'select' | 'insert' | 'update' | 'delete',
  role = 'user',
) {
  const meta = loadTableMetadata(table)
  return meta[`${kind}_permissions`]?.find((entry) => entry.role === role)?.permission ?? null
}

function resolveValue(value: unknown, userId: string): unknown {
  if (typeof value === 'string' && value.toLowerCase() === 'x-hasura-user-id') {
    return userId
  }
  if (Array.isArray(value)) return value.map((item) => resolveValue(item, userId))
  return value
}

function compare(op: string, actual: unknown, expected: unknown): boolean {
  switch (op) {
    case '_eq':
      return actual === expected
    case '_neq':
      return actual !== expected
    case '_in':
      return Array.isArray(expected) && expected.includes(actual)
    case '_nin':
      return Array.isArray(expected) && !expected.includes(actual)
    case '_is_null':
      return expected ? actual == null : actual != null
    case '_gt':
      return (actual as number) > (expected as number)
    case '_gte':
      return (actual as number) >= (expected as number)
    case '_lt':
      return (actual as number) < (expected as number)
    case '_lte':
      return (actual as number) <= (expected as number)
    default:
      throw new Error(`Opérateur Hasura non supporté par l'évaluateur : ${op}`)
  }
}

function findRelationship(table: string, name: string) {
  const meta = loadTableMetadata(table)
  const objectRel = meta.object_relationships?.find((rel) => rel.name === name)
  if (objectRel) return { kind: 'object' as const, rel: objectRel }
  const arrayRel = meta.array_relationships?.find((rel) => rel.name === name)
  if (arrayRel) return { kind: 'array' as const, rel: arrayRel }
  return null
}

/** Table cible d'une relation (nom de la table dans la fixture). */
function relationshipTarget(table: string, rel: Relationship): string {
  const manual = rel.using.manual_configuration
  if (manual) return manual.remote_table.name
  const fk = rel.using.foreign_key_constraint_on
  if (typeof fk === 'string') {
    const target = FK_COLUMN_TARGETS[fk]
    if (!target) throw new Error(`Cible FK inconnue pour ${table}.${fk}`)
    return target
  }
  if (!fk) throw new Error(`Relation ${table}.${rel.name} sans configuration`)
  return fk.table.name
}

function relatedRows(db: FixtureDb, table: string, row: Row, name: string): Row[] | null {
  const found = findRelationship(table, name)
  if (!found) return null
  const target = relationshipTarget(table, found.rel)
  const manual = found.rel.using.manual_configuration
  if (manual) {
    const mapping = Object.entries(manual.column_mapping)
    return (db[target] ?? []).filter((candidate) =>
      mapping.every(([local, remote]) => row[local] != null && candidate[remote] === row[local]),
    )
  }
  const fk = found.rel.using.foreign_key_constraint_on
  if (typeof fk === 'string') {
    const value = row[fk]
    return (db[target] ?? []).filter((candidate) => candidate.id === value)
  }
  return (db[target] ?? []).filter((candidate) => candidate[fk!.column] === row.id)
}

export function evaluateBoolExp(
  db: FixtureDb,
  table: string,
  row: Row,
  exp: BoolExp | null | undefined,
  userId: string,
): boolean {
  if (!exp) return true
  return Object.entries(exp).every(([key, value]) => {
    if (key === '_and') {
      return (value as BoolExp[]).every((sub) => evaluateBoolExp(db, table, row, sub, userId))
    }
    if (key === '_or') {
      return (value as BoolExp[]).some((sub) => evaluateBoolExp(db, table, row, sub, userId))
    }
    if (key === '_not') {
      return !evaluateBoolExp(db, table, row, value as BoolExp, userId)
    }
    if (key === '_exists') {
      const { _table, _where } = value as { _table: { name: string }; _where: BoolExp }
      return (db[_table.name] ?? []).some((candidate) =>
        evaluateBoolExp(db, _table.name, candidate, _where, userId),
      )
    }

    const rows = relatedRows(db, table, row, key)
    if (rows) {
      const target = relationshipTarget(table, findRelationship(table, key)!.rel)
      return rows.some((related) => evaluateBoolExp(db, target, related, value as BoolExp, userId))
    }

    return Object.entries(value as Record<string, unknown>).every(([op, expected]) =>
      compare(op, row[key], resolveValue(expected, userId)),
    )
  })
}

/** Lignes visibles par `userId` (permission select du rôle `user`). */
export function canSelect(db: FixtureDb, table: string, row: Row, userId: string) {
  const permission = getPermission(table, 'select')
  if (!permission) return false
  return evaluateBoolExp(db, table, row, permission.filter, userId)
}

/** Insertion autorisée : colonnes permises + check sur la ligne après `set`. */
export function canInsert(db: FixtureDb, table: string, input: Row, userId: string) {
  const permission = getPermission(table, 'insert')
  if (!permission) return false
  const columns = permission.columns ?? []
  const forbidden = Object.keys(input).filter(
    (column) => column !== 'id' && columns !== '*' && !columns.includes(column),
  )
  if (forbidden.length > 0) return false
  const preset = Object.fromEntries(
    Object.entries(permission.set ?? {}).map(([column, value]) => [column, resolveValue(value, userId)]),
  )
  const row = { ...input, ...preset } as Row
  const withRow = { ...db, [table]: [...(db[table] ?? []), row] }
  return evaluateBoolExp(withRow, table, row, permission.check, userId)
}

/** Mise à jour autorisée : filtre sur l'ancienne ligne, colonnes permises, check sur la nouvelle. */
export function canUpdate(
  db: FixtureDb,
  table: string,
  row: Row,
  changes: Record<string, unknown>,
  userId: string,
) {
  const permission = getPermission(table, 'update')
  if (!permission) return false
  if (!evaluateBoolExp(db, table, row, permission.filter, userId)) return false
  const columns = permission.columns ?? []
  if (columns !== '*' && Object.keys(changes).some((column) => !columns.includes(column))) {
    return false
  }
  const next = { ...row, ...changes } as Row
  const withRow = {
    ...db,
    [table]: (db[table] ?? []).map((candidate) => (candidate.id === row.id ? next : candidate)),
  }
  return evaluateBoolExp(withRow, table, next, permission.check, userId)
}
