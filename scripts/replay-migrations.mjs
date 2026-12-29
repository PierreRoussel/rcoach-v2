/**
 * Rejoue toutes les migrations Nhost sur un Postgres vide et jetable, puis vérifie que la
 * metadata Hasura ne cite que des tables, colonnes et fonctions qui existent : une seule
 * référence morte bloque tout le déploiement.
 *
 *   REPLAY_DATABASE_URL=postgres://postgres@127.0.0.1:5432/postgres node scripts/replay-migrations.mjs
 *
 * Crée puis supprime sa propre base `rcoach_replay`. N'accepte qu'un serveur local.
 * Les schémas `auth` et `storage`, gérés par Nhost, sont réduits à ce qu'utilisent les migrations.
 * Prérequis : `psql` dans le PATH.
 * REPLAY_KEEP=1 garde la base obtenue (pour scripts/test-group-classes-sql.mjs).
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'

import { missingReferences, versionOf } from './lib/migration-replay.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const MIGRATIONS_DIR = path.join(ROOT, 'nhost/migrations/default')
const METADATA_DIR = path.join(ROOT, 'nhost/metadata/databases/default')
const DATABASE = 'rcoach_replay'

const NHOST_SCHEMAS = `
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE SCHEMA auth;
CREATE TABLE auth.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz,
  disabled boolean NOT NULL DEFAULT false,
  display_name text NOT NULL DEFAULT '',
  avatar_url text NOT NULL DEFAULT '',
  locale varchar(2) NOT NULL DEFAULT 'fr',
  email citext UNIQUE,
  email_verified boolean NOT NULL DEFAULT false,
  default_role text NOT NULL DEFAULT 'user',
  is_anonymous boolean NOT NULL DEFAULT false,
  metadata jsonb
);
CREATE SCHEMA storage;
CREATE TABLE storage.buckets (
  id text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  download_expiration int NOT NULL DEFAULT 30,
  min_upload_file_size int NOT NULL DEFAULT 1,
  max_upload_file_size int NOT NULL DEFAULT 50000000,
  cache_control text DEFAULT 'max-age=3600',
  presigned_urls_enabled boolean NOT NULL DEFAULT true
);
CREATE TABLE storage.files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  bucket_id text NOT NULL DEFAULT 'default' REFERENCES storage.buckets (id),
  name text,
  size int,
  mime_type text,
  etag text,
  is_uploaded boolean DEFAULT false,
  uploaded_by_user_id uuid,
  metadata jsonb
);
`

/**
 * Défauts connus de migrations déjà appliquées en production : sans ces préparatifs, une
 * base neuve ne peut pas être reconstruite. Liste à ne pas allonger : une nouvelle
 * migration qui échoue ici se corrige avant le merge.
 */
const BEFORE_MIGRATION = {
  // Donne le premium à un compte de production, absent d'une base neuve.
  '1744870000000_grant_premium_indefinite_82ce7100': `
    INSERT INTO auth.users (id, email) VALUES ('82ce7100-c48a-486a-944e-711547395f43', 'replay@example.com');
    INSERT INTO public.profiles (id, friend_code) VALUES ('82ce7100-c48a-486a-944e-711547395f43', 'REPLAY01') ON CONFLICT DO NOTHING;`,
  // Lit une colonne que seule la migration suivante (1765950000000) crée.
  '1765940000000_exercise_forks': `
    ALTER TABLE public.exercises ADD COLUMN IF NOT EXISTS secondary_muscle_groups text[] NOT NULL DEFAULT '{}';`,
}

function fail(message) {
  console.error(`✗ ${message}`)
  process.exit(1)
}

const serverUrl = process.env.REPLAY_DATABASE_URL
if (!serverUrl) fail('REPLAY_DATABASE_URL est requis (Postgres local et jetable).')
const target = new URL(serverUrl)
if (!['localhost', '127.0.0.1', '[::1]'].includes(target.hostname)) {
  fail(`Refus : ${target.hostname} n'est pas un serveur local.`)
}
target.pathname = `/${DATABASE}`

function psql(url, { sql, file, singleTransaction = false }) {
  const args = ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-d', String(url)]
  if (singleTransaction) args.push('-1')
  args.push('-f', file ?? '-')
  const result = spawnSync('psql', args, {
    input: sql,
    encoding: 'utf8',
    env: { ...process.env, PGOPTIONS: '-c client_min_messages=warning' },
  })
  if (result.error) fail(`psql introuvable ou inutilisable : ${result.error.message}`)
  return { ok: result.status === 0, output: result.stdout.trim(), error: result.stderr.trim() }
}

function mustRun(url, options, label) {
  const result = psql(url, options)
  if (!result.ok) fail(`${label}\n${result.error}`)
  return result.output
}

/** Charge un YAML Hasura et résout ses entrées `!include fichier.yaml`. */
function loadIncluded(kind) {
  const dir = path.join(METADATA_DIR, kind)
  return parse(readFileSync(path.join(dir, `${kind}.yaml`), 'utf8')).map((entry) =>
    typeof entry === 'string' && entry.startsWith('!include ')
      ? parse(readFileSync(path.join(dir, entry.slice('!include '.length)), 'utf8'))
      : entry,
  )
}

const migrations = readdirSync(MIGRATIONS_DIR).sort((a, b) => versionOf(a) - versionOf(b))

mustRun(serverUrl, { sql: `DROP DATABASE IF EXISTS ${DATABASE};` }, 'Suppression de l’ancienne base')
mustRun(serverUrl, { sql: `CREATE DATABASE ${DATABASE};` }, 'Création de la base jetable')
try {
  mustRun(target, { sql: NHOST_SCHEMAS }, 'Schémas auth / storage')
  const startedAt = Date.now()
  for (const name of migrations) {
    const file = path.join(MIGRATIONS_DIR, name, 'up.sql')
    if (!existsSync(file)) throw new Error(`${name} : up.sql absent`)
    if (BEFORE_MIGRATION[name]) mustRun(target, { sql: BEFORE_MIGRATION[name] }, `Préparation de ${name}`)
    const { ok, error } = psql(target, { file, singleTransaction: true })
    if (!ok) throw new Error(`${name} échoue :\n${error}`)
  }
  console.log(`✓ ${migrations.length} migrations rejouées en ${((Date.now() - startedAt) / 1000).toFixed(1)} s`)

  const schema = JSON.parse(
    mustRun(
      target,
      {
        sql: `SELECT json_build_object(
          'columns', (SELECT json_agg(n.nspname || '.' || c.relname || '.' || a.attname)
            FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE a.attnum > 0 AND NOT a.attisdropped AND c.relkind IN ('r','v','m','p') AND n.nspname = 'public'),
          'functions', (SELECT json_agg(DISTINCT n.nspname || '.' || p.proname)
            FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public'));`,
      },
      'Lecture du schéma obtenu',
    ),
  )
  const metadata = { tables: loadIncluded('tables'), functions: loadIncluded('functions') }
  const missing = missingReferences(metadata, schema)
  if (missing.length > 0) throw new Error(`Metadata Hasura sans objet correspondant :\n  ${missing.join('\n  ')}`)
  console.log(`✓ metadata cohérente (${metadata.tables.length} tables, ${metadata.functions.length} fonctions)`)
} catch (error) {
  console.error(`✗ ${error.message}`)
  process.exitCode = 1
} finally {
  if (process.env.REPLAY_KEEP !== '1') psql(serverUrl, { sql: `DROP DATABASE IF EXISTS ${DATABASE};` })
}
