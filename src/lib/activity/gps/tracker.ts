import { Capacitor, registerPlugin } from '@capacitor/core'
import type { ActivityTrackerPlugin } from '@rcoach/capacitor-activity-tracker'

let plugin: ActivityTrackerPlugin | undefined

export function tracker(): ActivityTrackerPlugin {
  return (plugin ??= registerPlugin<ActivityTrackerPlugin>('ActivityTracker'))
}

/** Anciennes versions de l'app et site web : pas de module GPS. */
export const hasTracker = () => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('ActivityTracker')
