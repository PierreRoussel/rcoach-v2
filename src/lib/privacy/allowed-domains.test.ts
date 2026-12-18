/**
 * SPEC-RGPD-007 — liste blanche des domaines tiers.
 * Scanne les sources livrées (front, functions, shell Android, en-têtes Cloudflare) :
 * un domaine absent de `ALLOWED_DOMAINS` fait échouer le test. Les fichiers de test
 * ne sont pas livrés et ne sont pas scannés.
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { privacyPolicyDocument } from '@/content/legal/privacy'
import {
  ALLOWED_DOMAINS,
  findAllowedDomain,
  isAllowedDataHost,
  isLocalOrReservedHost,
  matchesDomainPattern,
} from '@/lib/privacy/allowed-domains'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')

const SCANNED_DIRECTORIES = ['src', 'functions', 'android/app/src/main/res', 'android/app/src/main/java']
const SCANNED_FILES = [
  'index.html',
  'capacitor.config.ts',
  'public/_headers',
  'public/_redirects',
  'android/app/src/main/AndroidManifest.xml',
]
const SCANNED_EXTENSIONS = /\.(ts|tsx|mts|js|mjs|css|html|mdx?|json|xml|java|kt)$/
const IGNORED_FILES = /\.(test|spec)\.[a-z]+$|routeTree\.gen\.ts$/

/**
 * Fichiers suivis par git : exclut les fichiers générés et ignorés (ex. `res/xml/config.xml`
 * écrit par `cap sync`), qui ne sont pas des sources livrées. `null` si git est indisponible.
 */
function trackedFiles(): Set<string> | null {
  try {
    const output = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
    return new Set(output.split('\n').filter(Boolean).map((file) => path.normalize(file)))
  } catch {
    return null
  }
}

const TRACKED_FILES = trackedFiles()

function listFiles(directory: string): string[] {
  const absolute = path.join(ROOT, directory)
  if (!fs.existsSync(absolute)) return []
  return fs
    .readdirSync(absolute, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(ROOT, path.join(entry.parentPath, entry.name)))
    .filter((file) => SCANNED_EXTENSIONS.test(file) && !IGNORED_FILES.test(file))
    .filter((file) => TRACKED_FILES === null || TRACKED_FILES.has(path.normalize(file)))
}

/**
 * Hôtes d'une URL absolue (`https://`, `wss://`…) ou d'un attribut `android:host`.
 * Les segments de gabarit (`${region}`) deviennent `*`.
 */
function extractHosts(text: string): string[] {
  const hosts = new Set<string>()
  const candidates = [
    ...[...text.matchAll(/\b(?:https?|wss?):\/\/((?:[\w*-]|\$\{[^}]*\}|\.)+)/g)].map((match) => match[1]),
    ...[...text.matchAll(/android:host="([^"]+)"/g)].map((match) => match[1]),
  ]
  for (const candidate of candidates) {
    const host = (candidate ?? '')
      .replace(/\$\{[^}]*\}/g, '*')
      .replace(/\.+$/, '')
      .toLowerCase()
    // Hôte entièrement dynamique (`${baseUrl}`) ou sans domaine : rien à contrôler.
    if (!/\.[a-z]{2,}$/.test(host)) continue
    hosts.add(host)
  }
  return [...hosts]
}

function scanSources(): Map<string, string[]> {
  const files = [...SCANNED_DIRECTORIES.flatMap(listFiles), ...SCANNED_FILES]
  const found = new Map<string, string[]>()
  for (const file of files) {
    const absolute = path.join(ROOT, file)
    if (!fs.existsSync(absolute)) continue
    for (const host of extractHosts(fs.readFileSync(absolute, 'utf8'))) {
      found.set(host, [...(found.get(host) ?? []), file.replaceAll('\\', '/')])
    }
  }
  return found
}

function cspDirectives(): Map<string, string[]> {
  const headers = fs.readFileSync(path.join(ROOT, 'public/_headers'), 'utf8')
  const csp = /Content-Security-Policy-Report-Only:\s*(.+)/.exec(headers)?.[1] ?? ''
  const directives = new Map<string, string[]>()
  for (const part of csp.split(';')) {
    const [name, ...sources] = part.trim().split(/\s+/)
    if (name) directives.set(name, sources)
  }
  return directives
}

function cspHost(source: string): string | null {
  const match = /^(?:https?|wss?):\/\/([^/:]+)/.exec(source)
  return match?.[1] ?? null
}

const privacyProcessors =
  privacyPolicyDocument.sections.find((section) => section.id === 'sous-traitants')?.paragraphs.join('\n') ?? ''

describe('liste blanche des domaines — fonctions pures', () => {
  it('un joker couvre les sous-domaines, pas le domaine nu', () => {
    expect(matchesDomainPattern('abc.graphql.eu-central-1.nhost.run', '*.nhost.run')).toBe(true)
    expect(matchesDomainPattern('*.graphql.*.nhost.run', '*.nhost.run')).toBe(true)
    expect(matchesDomainPattern('nhost.run', '*.nhost.run')).toBe(false)
    expect(matchesDomainPattern('evilnhost.run', '*.nhost.run')).toBe(false)
    expect(matchesDomainPattern('API.STRIPE.COM', 'api.stripe.com')).toBe(true)
  })

  it('reconnaît les hôtes locaux et réservés à la documentation', () => {
    for (const host of ['localhost', '127.0.0.1', '[::1]', 'app.test', 'evil.example', 'cdn.example.com']) {
      expect(isLocalOrReservedHost(host)).toBe(true)
    }
    expect(isLocalOrReservedHost('example.fr')).toBe(false)
    expect(isLocalOrReservedHost('tracker.io')).toBe(false)
  })

  it('distingue appel de données et simple lien', () => {
    expect(isAllowedDataHost('images.openfoodfacts.org')).toBe(true)
    expect(isAllowedDataHost('play.google.com')).toBe(false)
    expect(isAllowedDataHost('schema.org')).toBe(false)
    expect(isAllowedDataHost('www.google-analytics.com')).toBe(false)
  })

  it('extrait les hôtes des URL, gabarits et android:host', () => {
    const text = [
      'fetch(`https://${subdomain}.functions.${region}.nhost.run/v1/x`)',
      "fetch('https://api.stripe.com/v1/customers')",
      '`${storageUrl}/files` http://localhost:5173 http://127.0.0.1:*',
      '<data android:scheme="https" android:host="rcoach.fr" />',
      'wss://*.nhost.run',
    ].join('\n')
    expect(extractHosts(text).sort()).toEqual(
      ['*.functions.*.nhost.run', '*.nhost.run', 'api.stripe.com', 'rcoach.fr'].sort(),
    )
  })
})

describe('liste blanche des domaines — sources du dépôt', () => {
  const found = scanSources()

  it('trouve bien les domaines connus (le scan fonctionne)', () => {
    expect([...found.keys()]).toEqual(expect.arrayContaining(['api.stripe.com', 'wger.de', 'rcoach.fr']))
  })

  it('aucun domaine hors liste blanche dans front, functions, Android et en-têtes', () => {
    const unknown = [...found.entries()]
      .filter(([host]) => !isLocalOrReservedHost(host) && !findAllowedDomain(host))
      .map(([host, files]) => `${host} (${files.slice(0, 3).join(', ')})`)
    expect(unknown, 'Ajouter le domaine à src/lib/privacy/allowed-domains.ts (sous-traitant, finalité)').toEqual([])
  })

  it('chaque entrée de la liste sert encore ou est justifiée par une note', () => {
    const hosts = [...found.keys()]
    const stale = ALLOWED_DOMAINS.filter(
      (entry) => !entry.note && !hosts.some((host) => matchesDomainPattern(host, entry.pattern)),
    ).map((entry) => entry.pattern)
    expect(stale).toEqual([])
  })
})

describe('liste blanche des domaines — politique de confidentialité', () => {
  it('le champ inPrivacyPolicy reflète le texte de la politique', () => {
    for (const entry of ALLOWED_DOMAINS) {
      const mentioned = entry.privacyPolicyName !== null && privacyProcessors.includes(entry.privacyPolicyName)
      expect(mentioned, entry.pattern).toBe(entry.inPrivacyPolicy)
    }
  })

  it('tout destinataire d’un appel de données est cité parmi les sous-traitants', () => {
    const missing = ALLOWED_DOMAINS.filter((entry) => entry.usage === 'data' && !entry.inPrivacyPolicy).map(
      (entry) => `${entry.pattern} (${entry.processor})`,
    )
    expect(missing).toEqual([])
  })
})

describe('liste blanche des domaines — CSP Report-Only (public/_headers)', () => {
  const directives = cspDirectives()

  it('chaque hôte autorisé par la CSP est dans la liste blanche (usage data)', () => {
    const unlisted: string[] = []
    for (const [directive, sources] of directives) {
      for (const source of sources) {
        const host = cspHost(source)
        if (host && findAllowedDomain(host)?.usage !== 'data') unlisted.push(`${directive} ${host}`)
      }
    }
    expect(unlisted).toEqual([])
  })

  it('chaque domaine appelé depuis le navigateur est autorisé par sa directive CSP', () => {
    const missing: string[] = []
    for (const entry of ALLOWED_DOMAINS) {
      for (const directive of entry.csp ?? []) {
        const hosts = (directives.get(directive) ?? []).map(cspHost)
        if (!hosts.includes(entry.pattern)) missing.push(`${directive} ${entry.pattern}`)
      }
    }
    expect(missing).toEqual([])
  })
})
