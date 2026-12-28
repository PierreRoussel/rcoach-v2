import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  installClientErrorReporting,
  MAX_REPORTS_PER_LOAD,
  reportClientError,
  resetClientErrorReporterForTests,
} from './client-error-reporter'

const fetchMock = vi.fn()
const listeners = new Map<string, (event: unknown) => void>()

function stubBrowser(navigatorProps: Record<string, unknown> = {}) {
  vi.stubGlobal('window', {
    addEventListener: (type: string, listener: (event: unknown) => void) => listeners.set(type, listener),
  })
  vi.stubGlobal('navigator', { onLine: true, ...navigatorProps })
  vi.stubGlobal('document', {
    querySelector: () => ({ src: 'https://rcoach.fr/assets/index-AbC_12.js' }),
  })
  vi.stubGlobal('fetch', fetchMock)
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))
const bodies = () => fetchMock.mock.calls.map(([, init]) => JSON.parse((init as RequestInit).body as string))

describe('suivi des erreurs', () => {
  beforeEach(() => {
    resetClientErrorReporterForTests()
    listeners.clear()
    fetchMock.mockReset().mockResolvedValue({ ok: true })
    vi.stubEnv('DEV', false)
    vi.stubEnv('VITE_NHOST_SUBDOMAIN', 'demo')
    vi.stubEnv('VITE_NHOST_REGION', 'eu-central-1')
    stubBrowser()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('envoie une erreur globale et un rejet, avec route et version', async () => {
    installClientErrorReporting(() => '/app/workout/$id')
    listeners.get('error')!({ error: new TypeError('boum') })
    listeners.get('unhandledrejection')!({ reason: new Error('a@b.fr refusé') })
    await flush()
    expect(bodies()).toMatchObject([
      { platform: 'web', source: 'window', message: 'TypeError: boum', route: '/app/workout/$id', version: 'index-AbC_12' },
      { source: 'promise', message: 'Error: <email> refusé' },
    ])
  })

  it('dédoublonne et plafonne', async () => {
    reportClientError('window', new Error('même'))
    reportClientError('route', new Error('même'))
    await flush()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    for (const letter of 'abcdefghij') reportClientError('window', new Error(letter))
    await flush()
    expect(fetchMock).toHaveBeenCalledTimes(MAX_REPORTS_PER_LOAD)
  })

  it('un envoi en échec ne lève rien et n’est pas retenté', async () => {
    fetchMock.mockRejectedValue(new Error('réseau'))
    expect(() => reportClientError('window', new Error('x'))).not.toThrow()
    await flush()
    reportClientError('window', new Error('x'))
    await flush()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('ne transmet jamais le contenu d’un objet rejeté', async () => {
    reportClientError('promise', { weight: 82, email: 'a@b.fr' })
    await flush()
    expect(bodies()[0]).toMatchObject({ message: 'Valeur rejetée (object)', stack: '' })
  })

  it.each([
    new TypeError('Failed to fetch'),
    new Error('ResizeObserver loop limit exceeded'),
    Object.assign(new Error('annulé'), { name: 'AbortError' }),
    Object.assign(new Error('x'), { stack: 'at f (chrome-extension://abc/x.js:1:1)' }),
  ])('ignore le bruit : %s', async (error) => {
    reportClientError('promise', error)
    await flush()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    ['hors ligne', { onLine: false }],
    ['navigateur piloté', { webdriver: true }],
    ['Global Privacy Control', { globalPrivacyControl: true }],
    ['Do Not Track', { doNotTrack: '1' }],
  ])('muet : %s', async (_label, props) => {
    stubBrowser(props)
    reportClientError('window', new Error('x'))
    await flush()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('muet en dev', async () => {
    vi.stubEnv('DEV', true)
    reportClientError('window', new Error('x'))
    await flush()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
