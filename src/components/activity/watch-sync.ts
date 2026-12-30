import { activitySnapshot, applyActivityCommand } from '@/components/activity/watch'
import { useActivityStore } from '@/lib/activity/activity-store'
import { decodeActivityCommands, encodeActivitySnapshot } from '@/lib/wear/activity-snapshot'
import { drainActivityCommands, launchWearWorkoutApp, publishSnapshotJson, subscribeToActivityCommands } from '@/lib/wear/wear-bridge'
import { useActiveWorkoutStore } from '@/lib/workout/active-store'

const TICK_MS = 1_000
const RETRY_MS = 10_000

/**
 * Séance de sport au poignet (Android). La montre fait avancer le chrono seule : on ne lui écrit que
 * lorsque l'affichage change. Montre éteinte ou absente : le système garde le dernier état pour elle.
 */
export function startActivityWatchSync(): () => void {
  let shown = ''
  let launched: string | null = null
  let retryAt = 0
  let stopped = false
  let sending: Promise<void> | null = null

  async function send() {
    const { draft } = useActivityStore.getState()
    if (!draft) return
    const activity = activitySnapshot(draft, Date.now())
    const key = JSON.stringify(activity)
    if (key === shown) return
    try {
      await publishSnapshotJson(encodeActivitySnapshot(activity))
      shown = key
    } catch {
      retryAt = Date.now() + RETRY_MS
      return
    }
    if (launched !== activity.sessionId && !activity.finished) {
      launched = activity.sessionId
      void launchWearWorkoutApp()
    }
  }

  function tick() {
    if (stopped || sending || Date.now() < retryAt) return
    sending = send().finally(() => {
      sending = null
    })
  }

  async function replayCommands() {
    const commands = decodeActivityCommands(await drainActivityCommands())
    if (commands.length === 0) return
    commands.forEach(applyActivityCommand)
    // La montre attend une réponse, même si l'appui n'a rien changé.
    shown = ''
    tick()
  }
  const drain = () => void replayCommands().catch(() => undefined)

  const unsubscribe = useActivityStore.subscribe(tick)
  const timer = setInterval(tick, TICK_MS)
  const listening = subscribeToActivityCommands(drain)
  document.addEventListener('visibilitychange', drain)
  drain()
  tick()

  return () => {
    stopped = true
    unsubscribe()
    clearInterval(timer)
    document.removeEventListener('visibilitychange', drain)
    void listening.then((remove) => remove())
    void Promise.resolve(sending).then(() => {
      // Une musculation lancée entre-temps, ou un nouveau sport, a déjà pris la place.
      if (useActiveWorkoutStore.getState().startedAt || useActivityStore.getState().draft) return
      return publishSnapshotJson(encodeActivitySnapshot(null)).catch(() => undefined)
    })
  }
}
