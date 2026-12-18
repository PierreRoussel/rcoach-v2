import { readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import {
  checkAndroidVersions,
  parseDefaultConfig,
  parseGradleExt,
  resolveGradleExpression,
} from '../../../scripts/lib/android-versions.mjs'

const VARIABLES = `ext {
    minSdkVersion = 26
    // commentaire : https://example.com
    appVersionCode = 12
    appVersionName = '1.2.9'
    wearVersionCodeOffset = 1000000
}`

const APP = `android {
    defaultConfig {
        applicationId "com.rcoach.app"
        versionCode rootProject.ext.appVersionCode
        versionName rootProject.ext.appVersionName
    }
}`

const WEAR = `android {
    defaultConfig {
        // Même applicationId que le module phone
        applicationId 'com.rcoach.app'
        versionCode rootProject.ext.appVersionCode + rootProject.ext.wearVersionCodeOffset
        versionName rootProject.ext.appVersionName
        ndk { abiFilters 'arm64-v8a' }
    }
}`

describe('parsing Gradle', () => {
  it('lit les valeurs ext typées', () => {
    expect(parseGradleExt(VARIABLES)).toEqual({
      minSdkVersion: 26,
      appVersionCode: 12,
      appVersionName: '1.2.9',
      wearVersionCodeOffset: 1000000,
    })
  })

  it('lit defaultConfig et résout les sommes', () => {
    const config = parseDefaultConfig(WEAR)
    expect(config.applicationId).toBe('com.rcoach.app')
    expect(resolveGradleExpression(config.versionCode, parseGradleExt(VARIABLES))).toBe(1000012)
    expect(() => resolveGradleExpression('rootProject.ext.inconnu', {})).toThrow(/non résolue/)
  })
})

describe('checkAndroidVersions', () => {
  it('accepte la configuration téléphone + montre avec offset', () => {
    const result = checkAndroidVersions({ variables: VARIABLES, app: APP, wear: WEAR })
    expect(result.errors).toEqual([])
    expect(result.phone.versionCode).toBe(12)
    expect(result.wear.versionCode).toBe(1000012)
    expect(result.wear.versionName).toBe('1.2.9')
  })

  it('refuse un versionCode identique sous le même applicationId', () => {
    const wear = WEAR.replace(' + rootProject.ext.wearVersionCodeOffset', '')
    const result = checkAndroidVersions({ variables: VARIABLES, app: APP, wear })
    expect(result.ok).toBe(false)
    expect(result.errors.join('\n')).toMatch(/versionCode identique/)
  })

  it('refuse un numéro codé en dur et un versionName divergent', () => {
    const app = APP.replace('rootProject.ext.appVersionCode', '13').replace(
      'rootProject.ext.appVersionName',
      '"2.0.0"',
    )
    const result = checkAndroidVersions({ variables: VARIABLES, app, wear: WEAR })
    expect(result.errors.join('\n')).toMatch(/versionCode doit dériver/)
    expect(result.errors.join('\n')).toMatch(/versionName différent/)
  })

  it('détecte le chevauchement des plages téléphone/montre', () => {
    const variables = VARIABLES.replace('appVersionCode = 12', 'appVersionCode = 1000000')
    const result = checkAndroidVersions({ variables, app: APP, wear: WEAR })
    expect(result.errors.join('\n')).toMatch(/chevauchent/)
  })

  it('valide la configuration réelle du dépôt', () => {
    const android = path.resolve(__dirname, '../../../android')
    const read = (rel: string) => readFileSync(path.join(android, rel), 'utf8')
    const result = checkAndroidVersions({
      variables: read('variables.gradle'),
      app: read('app/build.gradle'),
      wear: read('wear/build.gradle'),
    })
    expect(result.errors).toEqual([])
    expect(result.phone.applicationId).toBe(result.wear.applicationId)
    expect(result.wear.versionCode).not.toBe(result.phone.versionCode)
  })
})
