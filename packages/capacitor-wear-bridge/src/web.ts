import { WebPlugin } from '@capacitor/core'

import type { WearBridgePlugin } from './definitions'

export class WearBridgeWeb extends WebPlugin implements WearBridgePlugin {
  async isWatchAvailable() {
    return { available: false, paired: false, hasRcoachWear: false }
  }

  async publishSnapshot() {
    return
  }

  async drainActivityCommands() {
    return { commandsJson: '[]' }
  }

  async launchWearApp() {
    return
  }

  async promptWearAppInstall() {
    return { launched: false, reason: 'unsupported_platform' }
  }
}
