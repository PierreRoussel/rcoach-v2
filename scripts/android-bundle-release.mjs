#!/usr/bin/env node
/**
 * Un seul AAB Play : module :app (Wear embarqué via wearApp).
 * Ne lance PAS :wear:bundleRelease (form factor Wear séparé — hors flux habituel).
 */
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const androidDir = resolve(root, 'android')
const keystoreProperties = resolve(androidDir, 'keystore.properties')

if (!existsSync(keystoreProperties)) {
  console.error(
    'android/keystore.properties manquant. Lance d’abord scripts/android-prepare-signing.mjs (ou copie manuelle).',
  )
  process.exit(1)
}

const gradlew = resolve(androidDir, 'gradlew')
chmodSync(gradlew, 0o755)
const result = spawnSync(gradlew, [':app:bundleRelease', '--no-daemon'], {
  cwd: androidDir,
  stdio: 'inherit',
  env: process.env,
  shell: false,
})

if (result.status !== 0) {
  process.exit(result.status ?? 1)
}

const aab = resolve(androidDir, 'app/build/outputs/bundle/release/app-release.aab')
console.log(`\nAAB Play (phone + Wear embarqué) :\n  ${aab}`)
