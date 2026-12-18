import type { NhostClient } from '@nhost/nhost-js'

import { RECORD_HEALTH_DATA_CONSENT } from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'

/**
 * Consentement explicite aux données de santé (RGPD art. 9.2.a, SPEC-RGPD-002)
 * recueilli à chaque activation de Health Connect : case non pré-cochée.
 */
export const HEALTH_DATA_CONSENT_LABEL =
  'J’accepte que RCoach traite mes données de santé issues de Health Connect (séances et fréquence cardiaque) pour mon suivi sportif. Ce consentement explicite (RGPD, art. 9) peut être retiré à tout moment en déconnectant Health Connect.'

/** Copie locale, purgée à la déconnexion (`USER_SCOPED_LOCAL_STORAGE_KEYS`). */
export const HEALTH_DATA_CONSENT_AT_KEY = 'rcoach:health_data_consent_at'

/** États où l'utilisateur peut lancer la connexion (le consentement est alors demandé). */
const CONNECTABLE_STATES = new Set(['disconnected', 'permissions_missing'])

export function requiresHealthDataConsent(connectionState: string): boolean {
  return CONNECTABLE_STATES.has(connectionState)
}

export function canStartHealthConnectActivation(input: {
  connectionState: string
  consentChecked: boolean
}): boolean {
  return !requiresHealthDataConsent(input.connectionState) || input.consentChecked
}

export function readLocalHealthDataConsentAt(): string | null {
  if (typeof window === 'undefined') {
    return null
  }
  return window.localStorage.getItem(HEALTH_DATA_CONSENT_AT_KEY)
}

function writeLocalHealthDataConsentAt(value: string | null) {
  if (typeof window === 'undefined') {
    return
  }
  if (value) {
    window.localStorage.setItem(HEALTH_DATA_CONSENT_AT_KEY, value)
  } else {
    window.localStorage.removeItem(HEALTH_DATA_CONSENT_AT_KEY)
  }
}

/** Backend pas encore migré (`record_health_data_consent` absent) : on ne bloque pas l'activation. */
export function isHealthDataConsentBackendMissing(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false
  }
  const message = error.message.toLowerCase()
  return (
    message.includes('record_health_data_consent') &&
    (message.includes('mutation_root') || message.includes('not found'))
  )
}

/**
 * Horodate le consentement (`granted = true`) ou son retrait (`false`) sur le
 * profil, à côté du consentement CGU. Copie locale pour le hors-ligne.
 */
export async function recordHealthDataConsent(
  nhost: NhostClient,
  granted: boolean,
  now: () => Date = () => new Date(),
): Promise<void> {
  writeLocalHealthDataConsentAt(granted ? now().toISOString() : null)

  try {
    await graphqlRequest<{ record_health_data_consent: { value: string } }>(
      nhost,
      RECORD_HEALTH_DATA_CONSENT,
      { granted },
    )
  } catch (error) {
    if (isHealthDataConsentBackendMissing(error)) {
      return
    }
    throw error
  }
}
