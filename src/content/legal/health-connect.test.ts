import { readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import {
  HEALTH_CONNECT_IN_APP_STEPS,
  HEALTH_CONNECT_PERMISSIONS,
  healthConnectDocument,
} from '@/content/legal/health-connect'
import { privacyPolicyDocument } from '@/content/legal/privacy'
import { LEGAL_BASE_URL, LEGAL_PATHS } from '@/lib/legal/config'
import { isStandaloneDocumentPath } from '@/lib/legal/standalone-documents'
import { MARKETING_STATIC_PATHS as PRERENDER_STATIC_PATHS } from '../../../scripts/lib/public-routes.mjs'

const root = path.resolve(__dirname, '../../..')
const read = (relative: string) => readFileSync(path.join(root, relative), 'utf8')

const APP_MANIFEST = 'android/app/src/main/AndroidManifest.xml'
const PLUGIN_DIR = 'packages/capacitor-health-connect/android/src/main'
const PLUGIN_KOTLIN = `${PLUGIN_DIR}/java/com/rcoach/healthconnect/HealthConnectPlugin.kt`

/** Classe de record Health Connect → suffixe de la permission Android. */
const RECORD_PERMISSION_SUFFIX: Record<string, string> = {
  ExerciseSessionRecord: 'EXERCISE',
  HeartRateRecord: 'HEART_RATE',
}

function declaredHealthPermissions(manifest: string) {
  return [...manifest.matchAll(/uses-permission android:name="(android\.permission\.health\.[A-Z_]+)"/g)]
    .map((match) => match[1])
    .sort()
}

/** Permissions du set `healthPermissions` (celles que le bouton Connecter demande). */
function requestedHealthPermissions(kotlin: string) {
  const block = /val healthPermissions[\s\S]*?setOf\(([\s\S]*?)\)\s*\n\s*\}/.exec(kotlin)?.[1] ?? ''
  return [...block.matchAll(/HealthPermission\.get(Read|Write)Permission\((\w+)::class\)/g)]
    .map(([, access, record]) => {
      const suffix = RECORD_PERMISSION_SUFFIX[record]
      if (!suffix) throw new Error(`record ${record} sans correspondance de permission`)
      return `android.permission.health.${access.toUpperCase()}_${suffix}`
    })
    .sort()
}

describe('permissions Health Connect (SPEC-STORE-001)', () => {
  const manifest = read(APP_MANIFEST)
  const kotlin = read(PLUGIN_KOTLIN)

  it('le manifest, le plugin et la page publique déclarent les mêmes permissions', () => {
    const documented = HEALTH_CONNECT_PERMISSIONS.map((entry) => entry.permission).sort()
    expect(declaredHealthPermissions(manifest)).toEqual(documented)
    expect(requestedHealthPermissions(kotlin)).toEqual(documented)
  })

  it('le manifest du plugin ne déclare aucune permission santé (déclarées par l’app)', () => {
    expect(declaredHealthPermissions(read(`${PLUGIN_DIR}/AndroidManifest.xml`))).toEqual([])
  })

  it('chaque permission de lecture correspond à un readRecords réel', () => {
    const readRecordTypes = [...kotlin.matchAll(/recordType = (\w+)::class/g)].map((match) => match[1])
    for (const { permission } of HEALTH_CONNECT_PERMISSIONS) {
      const match = /\.READ_([A-Z_]+)$/.exec(permission)
      if (!match) continue
      const record = Object.keys(RECORD_PERMISSION_SUFFIX).find(
        (name) => RECORD_PERMISSION_SUFFIX[name] === match[1],
      )
      expect(readRecordTypes, permission).toContain(record)
    }
  })

  it('READ_EXERCISE n’est pas déclarée tant qu’aucune séance externe n’est lue', () => {
    expect(kotlin).not.toMatch(/recordType = ExerciseSessionRecord::class/)
    expect(manifest).not.toContain('android.permission.health.READ_EXERCISE')
  })

  it('l’écran de justification Health Connect ouvre la page dédiée', () => {
    const url = `${LEGAL_BASE_URL}${LEGAL_PATHS.healthConnect}`
    for (const file of ['android/app/src/main/res/values/strings.xml', `${PLUGIN_DIR}/res/values/strings.xml`]) {
      expect(read(file), file).toContain(
        `<string name="health_connect_privacy_policy_url">${url}</string>`,
      )
    }
  })
})

describe('page publique Health Connect (SPEC-STORE-002)', () => {
  const text = (id: string) => {
    const found = healthConnectDocument.sections.find((entry) => entry.id === id)
    if (!found) throw new Error(`section ${id} absente`)
    return found.paragraphs.join('\n')
  }

  it('est publiée, prérendue et traitée comme document', () => {
    expect(LEGAL_PATHS.healthConnect).toBe('/legal/health-connect')
    expect(PRERENDER_STATIC_PATHS).toContain(LEGAL_PATHS.healthConnect)
    expect(isStandaloneDocumentPath(LEGAL_PATHS.healthConnect)).toBe(true)
  })

  it('couvre données, finalité, stockage, accès, révocation, suppression et export', () => {
    expect(healthConnectDocument.sections.map((section) => section.id)).toEqual([
      'activation',
      'donnees',
      'finalite',
      'stockage',
      'acces',
      'revocation',
      'suppression-export',
    ])
    expect(text('donnees')).toMatch(/fréquence cardiaque/)
    expect(text('acces')).toMatch(/coach/)
    expect(text('acces')).toMatch(/relation est active/)
    expect(text('revocation')).toContain(`${HEALTH_CONNECT_IN_APP_STEPS.join(' → ')} → Déconnecter`)
    expect(text('suppression-export')).toMatch(/Exporter mes données/)
    expect(text('finalite')).toMatch(/ni vendues, ni utilisées à des fins publicitaires/)
  })

  it('n’affiche pas de mention interne de validation juridique', () => {
    const all = healthConnectDocument.sections.flatMap((section) => section.paragraphs).join('\n')
    expect(all).not.toMatch(/⚖️|juriste|DPO/)
  })

  it('est liée depuis la politique de confidentialité', () => {
    const links = privacyPolicyDocument.sections.flatMap((section) => section.links ?? [])
    expect(links.map((link) => link.path)).toContain(LEGAL_PATHS.healthConnect)
  })
})
