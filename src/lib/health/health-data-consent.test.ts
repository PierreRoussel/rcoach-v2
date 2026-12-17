import type { NhostClient } from '@nhost/nhost-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/graphql/request', () => ({ graphqlRequest: vi.fn() }))

import { graphqlRequest } from '@/lib/graphql/request'
import {
  canStartHealthConnectActivation,
  HEALTH_DATA_CONSENT_LABEL,
  isHealthDataConsentBackendMissing,
  readLocalHealthDataConsentAt,
  recordHealthDataConsent,
  requiresHealthDataConsent,
} from '@/lib/health/health-data-consent'

const nhost = {} as NhostClient

function stubLocalStorage() {
  const store = new Map<string, string>()
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    },
  })
}

describe('consentement aux données de santé (Health Connect)', () => {
  beforeEach(() => {
    stubLocalStorage()
    vi.mocked(graphqlRequest).mockReset()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('le texte nomme l’article 9 et le retrait possible', () => {
    expect(HEALTH_DATA_CONSENT_LABEL).toMatch(/art\. 9/)
    expect(HEALTH_DATA_CONSENT_LABEL).toMatch(/retiré à tout moment/)
    expect(HEALTH_DATA_CONSENT_LABEL).toMatch(/fréquence cardiaque/)
  })

  it('exige la case cochée avant chaque activation, pas une fois connecté', () => {
    expect(requiresHealthDataConsent('disconnected')).toBe(true)
    expect(requiresHealthDataConsent('permissions_missing')).toBe(true)
    expect(requiresHealthDataConsent('connected')).toBe(false)
    expect(requiresHealthDataConsent('unsupported')).toBe(false)

    expect(
      canStartHealthConnectActivation({ connectionState: 'disconnected', consentChecked: false }),
    ).toBe(false)
    expect(
      canStartHealthConnectActivation({ connectionState: 'disconnected', consentChecked: true }),
    ).toBe(true)
    // Utilisateurs déjà connectés : jamais bloqués.
    expect(
      canStartHealthConnectActivation({ connectionState: 'connected', consentChecked: false }),
    ).toBe(true)
  })

  it('horodate le consentement côté serveur et localement', async () => {
    vi.mocked(graphqlRequest).mockResolvedValue({ record_health_data_consent: { value: 'x' } })
    await recordHealthDataConsent(nhost, true, () => new Date('2026-12-18T08:00:00Z'))

    expect(graphqlRequest).toHaveBeenCalledWith(nhost, expect.stringContaining('record_health_data_consent'), {
      granted: true,
    })
    expect(readLocalHealthDataConsentAt()).toBe('2026-12-18T08:00:00.000Z')
  })

  it('efface l’horodatage au retrait du consentement', async () => {
    vi.mocked(graphqlRequest).mockResolvedValue({ record_health_data_consent: { value: 'x' } })
    await recordHealthDataConsent(nhost, true)
    await recordHealthDataConsent(nhost, false)

    expect(graphqlRequest).toHaveBeenLastCalledWith(nhost, expect.any(String), { granted: false })
    expect(readLocalHealthDataConsentAt()).toBeNull()
  })

  it('ne bloque pas si le backend n’est pas encore migré, mais remonte les autres erreurs', async () => {
    vi.mocked(graphqlRequest).mockRejectedValueOnce(
      new Error("field 'record_health_data_consent' not found in type: 'mutation_root'"),
    )
    await expect(recordHealthDataConsent(nhost, true)).resolves.toBeUndefined()

    vi.mocked(graphqlRequest).mockRejectedValueOnce(new Error('network down'))
    await expect(recordHealthDataConsent(nhost, true)).rejects.toThrow('network down')

    expect(isHealthDataConsentBackendMissing(new Error('autre'))).toBe(false)
  })
})
