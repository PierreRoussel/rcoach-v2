#!/usr/bin/env node
/**
 * Prépare la signature release Play (upload keystore) hors git.
 *
 * Env requis :
 *   RCOACH_UPLOAD_KEYSTORE_BASE64  — contenu .jks en base64
 *   RCOACH_UPLOAD_STORE_PASSWORD
 *   RCOACH_UPLOAD_KEY_PASSWORD
 * Optionnel :
 *   RCOACH_UPLOAD_KEY_ALIAS        — défaut : upload
 *   RCOACH_UPLOAD_STORE_FILE       — défaut : app/upload-keystore.jks (relatif à android/)
 *
 * Usage : node scripts/android-prepare-signing.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const androidDir = resolve(root, 'android')

const storeFileRel =
  process.env.RCOACH_UPLOAD_STORE_FILE?.trim() || 'app/upload-keystore.jks'
const keyAlias = process.env.RCOACH_UPLOAD_KEY_ALIAS?.trim() || 'upload'
const storePassword = process.env.RCOACH_UPLOAD_STORE_PASSWORD
const keyPassword = process.env.RCOACH_UPLOAD_KEY_PASSWORD
const keystoreB64 = process.env.RCOACH_UPLOAD_KEYSTORE_BASE64

const missing = []
if (!keystoreB64) missing.push('RCOACH_UPLOAD_KEYSTORE_BASE64')
if (!storePassword) missing.push('RCOACH_UPLOAD_STORE_PASSWORD')
if (!keyPassword) missing.push('RCOACH_UPLOAD_KEY_PASSWORD')

if (missing.length > 0) {
  console.error(
    [
      'Signature Play impossible : secrets manquants.',
      `Manquant : ${missing.join(', ')}`,
      '',
      'Build habituel (1 AAB phone + Wear embarqué) :',
      '  npm run build:android:release',
      '',
      'Fournir le keystore d’upload existant (ne pas en créer un nouveau si l’app est déjà sur Play).',
      'Voir docs/play-store-compliance.md',
    ].join('\n'),
  )
  process.exit(1)
}

const storeFileAbs = resolve(androidDir, storeFileRel)
mkdirSync(dirname(storeFileAbs), { recursive: true })
writeFileSync(storeFileAbs, Buffer.from(keystoreB64, 'base64'))

const propertiesPath = resolve(androidDir, 'keystore.properties')
writeFileSync(
  propertiesPath,
  [
    `# Généré par scripts/android-prepare-signing.mjs — ne pas committer`,
    `storeFile=${storeFileRel}`,
    `storePassword=${storePassword}`,
    `keyAlias=${keyAlias}`,
    `keyPassword=${keyPassword}`,
    '',
  ].join('\n'),
  { mode: 0o600 },
)

console.log(`Signing prêt : ${storeFileRel} + keystore.properties`)
