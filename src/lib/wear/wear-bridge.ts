import { Capacitor, registerPlugin } from '@capacitor/core'

import type { WearBridgePlugin } from '@rcoach/capacitor-wear-bridge'
import type { WearWatchStatus } from '../../../packages/capacitor-wear-bridge/src/definitions'
import type { WorkoutSnapshot, WatchCommand } from '@/lib/wear/workout-sync-protocol'
import {
  decodeWatchCommand,
  encodeWorkoutSnapshot,
} from '@/lib/wear/workout-sync-protocol'

export type { WearWatchStatus }
export type { PromptWearAppInstallResult } from '../../../packages/capacitor-wear-bridge/src/definitions'

const NO_WATCH_STATUS: WearWatchStatus = {
  available: false,
  paired: false,
  hasRcoachWear: false,
}

let cachedBridge: WearBridgePlugin | null | undefined

function loadWearBridge(): WearBridgePlugin | null {
  if (cachedBridge !== undefined) {
    return cachedBridge
  }

  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    cachedBridge = null
    return cachedBridge
  }

  cachedBridge = registerPlugin<WearBridgePlugin>('WearBridge', {
    web: () =>
      import('../../../packages/capacitor-wear-bridge/src/web').then(
        (module) => new module.WearBridgeWeb(),
      ),
  })
  return cachedBridge
}

export async function getWearWatchStatus(): Promise<WearWatchStatus> {
  const bridge = loadWearBridge()
  if (!bridge) {
    return NO_WATCH_STATUS
  }

  try {
    return await bridge.isWatchAvailable()
  } catch {
    return NO_WATCH_STATUS
  }
}

export async function isWearBridgeSupported() {
  const status = await getWearWatchStatus()
  return status.available
}

export async function publishSnapshotJson(snapshotJson: string) {
  await loadWearBridge()?.publishSnapshot({ snapshotJson })
}

export function publishWorkoutSnapshot(snapshot: WorkoutSnapshot) {
  return publishSnapshotJson(encodeWorkoutSnapshot(snapshot))
}

/** Appuis de la montre gardés par le téléphone, même app fermée ; lus une seule fois. */
export async function drainActivityCommands(): Promise<string> {
  return (await loadWearBridge()?.drainActivityCommands())?.commandsJson ?? '[]'
}

export async function subscribeToActivityCommands(handler: () => void) {
  const listener = await loadWearBridge()
    ?.addListener('activityCommand', handler)
    .catch(() => undefined)
  return () => void listener?.remove()
}

export async function launchWearWorkoutApp() {
  const bridge = loadWearBridge()
  if (!bridge) {
    return
  }

  try {
    await bridge.launchWearApp()
  } catch {
    // Montre non joignable — le snapshot Data Layer ouvrira l'app en secours.
  }
}

export async function promptWearAppInstall() {
  const bridge = loadWearBridge()
  if (!bridge) {
    return { launched: false, reason: 'unsupported_platform' as const }
  }

  try {
    return await bridge.promptWearAppInstall()
  } catch {
    return { launched: false, reason: 'prompt_failed' as const }
  }
}

export async function subscribeToWatchCommands(
  handler: (command: WatchCommand) => void,
) {
  const bridge = loadWearBridge()
  if (!bridge) {
    return () => undefined
  }

  const listener = await bridge.addListener('watchCommand', (event) => {
    handler(decodeWatchCommand(event.commandJson))
  })

  return () => {
    void listener.remove()
  }
}

export function formatWearWatchStatusLabel(status: WearWatchStatus) {
  if (status.hasRcoachWear || status.available) {
    return 'Montre Wear OS connectée'
  }

  if (status.paired) {
    return 'Montre appairée — installez RCoach sur la montre'
  }

  return 'Montre non appairée (app Wear OS)'
}
