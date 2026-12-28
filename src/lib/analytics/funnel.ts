import { Capacitor } from '@capacitor/core'

import type { FunnelPlatform, FunnelStep } from '@/lib/analytics/funnel-steps'
import { buildNhostFunctionUrl } from '@/lib/nhost/function-request'

/**
 * Mesure de l'arrivée, sans identifiant : chaque étape est comptée une fois par
 * installation. Le stockage local ne retient que les étapes déjà franchies ; le serveur
 * ne reçoit que l'étape et la plateforme.
 */
export const FUNNEL_STORAGE_KEY = 'rcoach:funnel'

type FunnelState = {
  /** Installation déjà connectée avant la mesure : jamais comptée. */
  excluded?: true
  steps: Partial<Record<FunnelStep, 'pending' | 'sent'>>
}

/** Étapes déjà tentées depuis le chargement : un échec attend le prochain lancement. */
const attempted = new Set<FunnelStep>()

export function resetFunnelForTests() {
  attempted.clear()
}

function isFunnelEnabled(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false
  // Opt-in des tests e2e, qui tournent sur le serveur de dev avec un navigateur piloté.
  if ((window as { __rcoachFunnelTest?: boolean }).__rcoachFunnelTest) return true
  if (import.meta.env.DEV || navigator.webdriver) return false
  const signals = navigator as { globalPrivacyControl?: boolean; doNotTrack?: string | null }
  return signals.globalPrivacyControl !== true && signals.doNotTrack !== '1'
}

function readState(): FunnelState | null {
  const raw = localStorage.getItem(FUNNEL_STORAGE_KEY)
  if (!raw) return null
  const parsed = JSON.parse(raw) as Partial<FunnelState> | null
  return { ...(parsed?.excluded ? { excluded: true as const } : {}), steps: parsed?.steps ?? {} }
}

function writeState(state: FunnelState) {
  localStorage.setItem(FUNNEL_STORAGE_KEY, JSON.stringify(state))
}

function currentPlatform(): FunnelPlatform {
  return Capacitor.getPlatform() === 'android' ? 'android' : 'web'
}

async function sendStep(step: FunnelStep) {
  const url = buildNhostFunctionUrl('funnel-event')
  if (!url) return
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ step, platform: currentPlatform() }),
      // La connexion Google quitte la page juste après le clic.
      keepalive: true,
    })
    if (!response.ok) return
    const state = readState()
    if (!state) return
    writeState({ ...state, steps: { ...state.steps, [step]: 'sent' } })
  } catch {
    // Hors ligne : l'étape reste « pending » et repart au prochain lancement.
  }
}

/** Compte une étape, une seule fois par installation. N'échoue jamais côté appelant. */
export function trackFunnelStep(step: FunnelStep): void {
  try {
    if (!isFunnelEnabled()) return

    let state = readState()
    if (!state) {
      state = step === 'first_open' ? { steps: {} } : { excluded: true, steps: {} }
      writeState(state)
    }
    if (state.excluded) return

    if (!state.steps[step]) {
      state = { ...state, steps: { ...state.steps, [step]: 'pending' } }
      writeState(state)
    }

    for (const [name, status] of Object.entries(state.steps) as Array<[FunnelStep, string]>) {
      if (status !== 'pending' || attempted.has(name)) continue
      attempted.add(name)
      void sendStep(name)
    }
  } catch {
    // Stockage bloqué ou illisible : pas de mesure, l'app continue.
  }
}
