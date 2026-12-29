import { Capacitor, registerPlugin } from '@capacitor/core'
import type {
  SessionNotificationEvent,
  SessionNotificationPlugin,
} from '@rcoach/capacitor-session-notification'

import { isStaleWatchSetCommand } from '@/lib/wear/workout-sync-protocol'
import { useActiveWorkoutStore } from '@/lib/workout/active-store'
import { buildSessionNotificationPlan } from '@/lib/workout/session-notification-plan'

/**
 * Notification de séance en cours (Android). L'app envoie le déroulé à chaque changement ;
 * le code natif l'affiche quand l'app quitte l'écran, le fait avancer seul, et garde chaque
 * action. Ici on rejoue ces actions dans la séance, avec leur heure réelle.
 */

const PERMISSION_ASKED_KEY = 'rcoach:session-notification-asked'

let plugin: SessionNotificationPlugin | null = null
let onOpen: (() => void) | null = null
let started: Promise<void> | null = null
let queue: Promise<void> = Promise.resolve()
let lastPlanJson: string | null = null
let lastInputs: unknown[] = []
let catchingUp = false

/** Vrai du départ en arrière-plan jusqu'à la relecture des actions au retour. */
export function isSessionNotificationCatchingUp() {
  return catchingUp
}

/** Rejoue les actions ; celles d'une autre séance ou d'une série disparue sont ignorées. */
export async function replaySessionNotificationEvents(events: SessionNotificationEvent[]) {
  for (const event of [...events].sort((a, b) => a.id - b.id)) {
    const store = useActiveWorkoutStore.getState()
    if (event.sessionId !== store.startedAt) continue

    if (event.type === 'endRest') {
      store.skipRest({ silent: true })
      continue
    }

    const { exerciseIndex, setIndex, exerciseId } = event
    if (
      exerciseIndex == null ||
      setIndex == null ||
      isStaleWatchSetCommand({ exerciseIndex, setIndex, exerciseId }, store)
    ) {
      continue
    }

    if (event.type === 'startHold') {
      store.startHold(exerciseIndex, setIndex, { startedAtMs: event.at })
    } else {
      await store.completeStep(exerciseIndex, setIndex, {
        completedAt: new Date(event.at).toISOString(),
        ...(event.durationSeconds != null ? { durationSeconds: event.durationSeconds } : {}),
      })
    }
  }
}

/** Une opération native à la fois : un plan ne part jamais entre lecture et rejeu des actions. */
function enqueue(task: (native: SessionNotificationPlugin) => Promise<void>) {
  const native = plugin
  if (!native) return Promise.resolve()
  queue = queue.then(() => task(native)).catch(() => undefined)
  return queue
}

async function drain(native: SessionNotificationPlugin) {
  const { eventsJson, opened } = await native.drain()
  const events = JSON.parse(eventsJson) as SessionNotificationEvent[]
  if (events.length > 0) {
    await replaySessionNotificationEvents(events)
    await native.ack({ upTo: Math.max(...events.map((event) => event.id)) })
    lastPlanJson = null
  }
  if (opened && useActiveWorkoutStore.getState().startedAt) onOpen?.()
}

async function publish(native: SessionNotificationPlugin) {
  const plan = buildSessionNotificationPlan(useActiveWorkoutStore.getState())
  const planJson = plan ? JSON.stringify(plan) : ''
  if (planJson === lastPlanJson) return
  if (!plan) {
    await native.clear()
  } else {
    const { accepted } = await native.update({ planJson })
    if (!accepted) {
      // Action faite entre-temps : `sessionAction` ou le retour dans l'app republiera.
      lastPlanJson = null
      return
    }
  }
  lastPlanJson = planJson
}

function catchUp() {
  return enqueue(async (native) => {
    await drain(native)
    await publish(native)
  })
}

/** Le store change chaque seconde pendant un repos : ne recalculer que si le plan peut changer. */
function planInputsChanged() {
  const state = useActiveWorkoutStore.getState()
  const inputs = [
    state.startedAt,
    state.title,
    state.sessionMode,
    state.exercises,
    state.activeStepIndex,
    state.lastCompletedStep,
    state.defaultRestSeconds,
    state.isResting,
    state.restEndsAt,
    state.isHolding,
    state.holdEndsAt,
  ]
  if (inputs.length === lastInputs.length && inputs.every((value, i) => value === lastInputs[i])) {
    return false
  }
  lastInputs = inputs
  return true
}

/** Demandée une seule fois, à la première séance : sans elle, rien ne s'affiche. */
async function askPermissionOnce() {
  try {
    if (localStorage.getItem(PERMISSION_ASKED_KEY)) return
    const { LocalNotifications } = await import('@capacitor/local-notifications')
    if ((await LocalNotifications.checkPermissions()).display !== 'prompt') return
    localStorage.setItem(PERMISSION_ASKED_KEY, '1')
    await LocalNotifications.requestPermissions()
  } catch {
    // Refus ou plugin indisponible : la séance continue sans notification.
  }
}

async function start(native: SessionNotificationPlugin) {
  plugin = native
  useActiveWorkoutStore.subscribe((state, previous) => {
    if (state.startedAt && !previous.startedAt) void askPermissionOnce()
    if (planInputsChanged()) void enqueue(publish)
  })

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      catchingUp = useActiveWorkoutStore.getState().startedAt != null
      return
    }
    void catchUp().finally(() => {
      catchingUp = false
    })
  })

  await native.addListener('sessionAction', () => void catchUp())
  await catchUp()
}

/**
 * À appeler une fois le brouillon restauré (sinon les actions en attente seraient jugées
 * étrangères à la séance). Sans effet hors Android ; les appels suivants changent `onOpen`.
 */
export function startSessionNotification(options: { onOpen: () => void }): Promise<void> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    return Promise.resolve()
  }
  onOpen = options.onOpen
  started ??= start(registerPlugin<SessionNotificationPlugin>('SessionNotification'))
  return started
}
