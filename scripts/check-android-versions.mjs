#!/usr/bin/env node
/**
 * Vérifie la cohérence versionCode / versionName téléphone (:app) et montre (:wear)
 * définis dans android/variables.gradle (SPEC-DISP-003). Ne modifie rien.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { checkAndroidVersions } from './lib/android-versions.mjs'

const androidDir = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'android')
const read = (rel) => readFileSync(path.join(androidDir, rel), 'utf8')

const result = checkAndroidVersions({
  variables: read('variables.gradle'),
  app: read('app/build.gradle'),
  wear: read('wear/build.gradle'),
})

for (const [label, mod] of [
  ['téléphone', result.phone],
  ['montre', result.wear],
]) {
  console.log(`${label.padEnd(9)} ${mod.applicationId} versionCode=${mod.versionCode} versionName=${mod.versionName}`)
}

if (!result.ok) {
  for (const error of result.errors) console.error(`ÉCHEC : ${error}`)
  process.exit(1)
}
console.log('OK : versions Android téléphone/montre cohérentes.')
