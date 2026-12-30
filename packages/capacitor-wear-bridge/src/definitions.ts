import type { PluginListenerHandle } from '@capacitor/core'

export type WorkoutSnapshotPayload = Record<string, unknown>

export type WearWatchStatus = {
  available: boolean
  paired: boolean
  hasRcoachWear: boolean
}

export type PromptWearAppInstallResult = {
  launched: boolean
  reason?: string
}

export interface WearBridgePlugin {
  isWatchAvailable(): Promise<WearWatchStatus>
  publishSnapshot(options: { snapshotJson: string }): Promise<void>
  launchWearApp(): Promise<void>
  promptWearAppInstall(): Promise<PromptWearAppInstallResult>
  /** Appuis reçus pendant une séance de sport, dans l'ordre ; la file est vidée. */
  drainActivityCommands(): Promise<{ commandsJson: string }>
  /** Un appui vient d'entrer dans la file. */
  addListener(eventName: 'activityCommand', listenerFunc: () => void): Promise<PluginListenerHandle>
  addListener(
    eventName: 'watchCommand',
    listenerFunc: (event: { commandJson: string }) => void,
  ): Promise<PluginListenerHandle>
}
