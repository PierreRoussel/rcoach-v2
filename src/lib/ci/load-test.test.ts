import { describe, expect, it } from 'vitest'

import {
  isProductionTarget,
  parseArgs,
  percentile,
  resolveTargets,
  summarize,
} from '../../../scripts/lib/load-test.mjs'

describe('test de charge : garde de production', () => {
  it.each([
    'https://rcoach.fr',
    'https://www.rcoach.fr/tarifs',
    'https://RCOACH.fr.',
    'https://projet.graphql.eu-central-1.nhost.run/v1',
  ])('%s est la production', (url) => expect(isProductionTarget(url)).toBe(true))

  it.each(['http://127.0.0.1:4173', 'http://localhost:5173', 'https://local.graphql.local.nhost.run/v1', 'https://rcoach.fr.exemple.com'])(
    '%s ne l’est pas',
    (url) => expect(isProductionTarget(url)).toBe(false),
  )

  it('un chemin ne peut pas viser un autre hôte', () => {
    expect(resolveTargets({ url: 'http://127.0.0.1:4173', paths: ['/', '/tarifs'] })).toEqual([
      'http://127.0.0.1:4173/',
      'http://127.0.0.1:4173/tarifs',
    ])
    expect(() => resolveTargets({ url: 'http://127.0.0.1:4173', paths: ['//rcoach.fr/'] })).toThrow(/sort de/)
    expect(() => resolveTargets({ url: 'file:///etc/passwd', paths: ['/'] })).toThrow(/http/)
  })
})

describe('test de charge : options', () => {
  it('lit les deux écritures, avec des chemins multiples', () => {
    expect(parseArgs(['--url', 'http://localhost', '--path=/a', '--path', '/b?x=1', '--concurrency=3'])).toMatchObject({
      url: 'http://localhost',
      paths: ['/a', '/b?x=1'],
      concurrency: 3,
      allowProduction: false,
    })
  })

  it('refuse une option inconnue, hors bornes ou absente', () => {
    expect(() => parseArgs([])).toThrow('--url est requis')
    expect(() => parseArgs(['--url', 'http://localhost', '--concurrency', '5000'])).toThrow(/entre 1 et 200/)
    expect(() => parseArgs(['--url', 'http://localhost', '--post', '1'])).toThrow(/inconnue/)
    expect(() => parseArgs(['--url'])).toThrow(/manquante/)
  })
})

describe('test de charge : résumé', () => {
  it('percentile au rang le plus proche', () => {
    const sorted = Array.from({ length: 100 }, (_, index) => index + 1)
    expect([50, 95, 99, 100].map((p) => percentile(sorted, p))).toEqual([50, 95, 99, 100])
    expect(percentile([7], 99)).toBe(7)
    expect(percentile([], 50)).toBeNull()
  })

  it('compte les HTTP >= 400 et les échecs réseau, ces derniers hors latence', () => {
    const summary = summarize(
      [
        { status: 200, ms: 10 },
        { status: 503, ms: 30 },
        { status: null, cause: 'ECONNREFUSED', ms: 9_000 },
        { status: 301, ms: 20 },
      ],
      2_000,
    )
    expect(summary).toMatchObject({
      requests: 4,
      perSecond: 2,
      p50: 20,
      max: 30,
      errorRate: 0.5,
      causes: { 'HTTP 503': 1, ECONNREFUSED: 1 },
    })
  })
})
