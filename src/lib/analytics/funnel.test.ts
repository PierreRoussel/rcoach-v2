import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { FUNNEL_STORAGE_KEY, resetFunnelForTests, trackFunnelStep } from './funnel'

const store = new Map<string, string>()
const fetchMock = vi.fn()

function sentSteps() {
  return fetchMock.mock.calls.map(([, init]) => JSON.parse((init as RequestInit).body as string))
}

function stubBrowser(navigatorProps: Record<string, unknown> = {}) {
  vi.stubGlobal('window', {})
  vi.stubGlobal('navigator', navigatorProps)
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  })
  vi.stubGlobal('fetch', fetchMock)
}

describe('trackFunnelStep', () => {
  beforeEach(() => {
    store.clear()
    resetFunnelForTests()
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

  it('compte chaque étape une seule fois, même après relance', async () => {
    trackFunnelStep('first_open')
    trackFunnelStep('first_open')
    trackFunnelStep('signed_in')
    await vi.waitFor(() => expect(store.get(FUNNEL_STORAGE_KEY)).not.toContain('pending'))
    resetFunnelForTests()
    trackFunnelStep('signed_in')
    expect(sentSteps()).toEqual([
      { step: 'first_open', platform: 'web' },
      { step: 'signed_in', platform: 'web' },
    ])
  })

  it('exclut une installation déjà connectée avant la mesure', () => {
    trackFunnelStep('signed_in')
    trackFunnelStep('first_open')
    trackFunnelStep('workout_completed')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('renvoie au lancement suivant une étape non transmise', () => {
    fetchMock.mockRejectedValueOnce(new Error('hors ligne'))
    trackFunnelStep('first_open')
    trackFunnelStep('first_open')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    resetFunnelForTests()
    trackFunnelStep('auth_started')
    expect(sentSteps().map((event) => event.step)).toEqual(['first_open', 'first_open', 'auth_started'])
  })

  it.each([{ webdriver: true }, { doNotTrack: '1' }, { globalPrivacyControl: true }])(
    'ne mesure rien avec %j',
    (props) => {
      stubBrowser(props)
      trackFunnelStep('first_open')
      expect(fetchMock).not.toHaveBeenCalled()
      expect(store.size).toBe(0)
    },
  )

  it('ne casse pas l’app si le stockage est bloqué', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('bloqué')
      },
    })
    expect(() => trackFunnelStep('first_open')).not.toThrow()
  })
})
