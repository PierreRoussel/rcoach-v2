import type { PluginListenerHandle } from '@capacitor/core'

export type TrackerStatus = {
  /** `false` : version publiée sans GPS, ou téléphone sans puce GPS. */
  supported: boolean
  /** `approximate` : seule la position approximative est autorisée, trop imprécise pour mesurer. */
  permission: 'prompt' | 'granted' | 'approximate' | 'denied'
  /** Localisation activée dans les réglages du téléphone. */
  locationOn: boolean
}

export type TrackerConfig = {
  sessionId: string
  title: string
  /** m/s ; au-delà, un point est une erreur de mesure. */
  maxSpeed: number
  speedInKmh: boolean
  goalMeters?: number
  goalSeconds?: number
  steps: Array<{ name: string; seconds?: number; meters?: number }>
}

export interface ActivityTrackerPlugin {
  status(): Promise<TrackerStatus>
  requestAccess(): Promise<TrackerStatus>
  openSettings(): Promise<void>
  startSearch(): Promise<void>
  stopSearch(): Promise<void>
  /** Démarre ou reprend ; `at` date la pause ou la reprise, `stepStartedAt` est en secondes actives. */
  start(options: {
    configJson: string
    startedAt: number
    paused: boolean
    at: number
    stepIndex: number
    stepStartedAt: number
  }): Promise<void>
  setPaused(options: { paused: boolean; at: number }): Promise<void>
  setStep(options: { index: number; startedAt: number }): Promise<void>
  /** Arrête le suivi ; le tracé reste. */
  stop(): Promise<void>
  /** Lignes écrites depuis `from` (octets). */
  read(options: { sessionId: string; from: number }): Promise<{ text: string; next: number }>
  remove(options: { sessionId: string }): Promise<void>
  /** Arrête le suivi et efface tous les tracés. */
  clear(): Promise<void>
  addListener(eventName: 'trackUpdate', listener: () => void): Promise<PluginListenerHandle>
  addListener(eventName: 'signal', listener: (event: { accuracy: number }) => void): Promise<PluginListenerHandle>
}
