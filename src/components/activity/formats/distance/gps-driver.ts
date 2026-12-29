import type { ActivityTrackerPlugin, TrackerConfig } from '@rcoach/capacitor-activity-tracker'

import { STEP } from '@/components/activity/formats/distance/logic'
import { buildPlan, planPosition, stepName } from '@/components/activity/formats/distance/plan'
import { distanceProfile } from '@/components/activity/formats/distance/profile'
import { readSetup } from '@/components/activity/formats/distance/setup'
import { useActivityStore } from '@/lib/activity/activity-store'
import { gpsMode, gpsResult } from '@/lib/activity/gps/result'
import { maxSpeed } from '@/lib/activity/gps/sports'
import { useGpsStore } from '@/lib/activity/gps/store'
import { Track } from '@/lib/activity/gps/track'
import { tracker } from '@/lib/activity/gps/tracker'
import { activeSeconds, activityMarks, activityStartedAt, activityStatus } from '@/lib/activity/session'
import type { ActivityDraft, ActivityEvent } from '@/lib/activity/types'

/**
 * Relie la séance au suivi GPS d'Android. Le service natif mesure seul, écran verrouillé ou app
 * fermée, et écrit tout dans un fichier ; ici on relit ce fichier, on met la distance dans la
 * séance et on rejoue les pauses de la notification avec leur heure réelle.
 */
type Current = {
  id: string
  track: Track
  from: number
  status: ReturnType<typeof activityStatus>
  steps: number
  /** Service natif arrêté : séance finie, ou continuée sans GPS. */
  stopped: boolean
}

export function trackerConfig(draft: ActivityDraft): TrackerConfig {
  const setup = readSetup(draft.setup, draft.sportKey)
  const goal = setup.mode === 'goal'
  return {
    sessionId: draft.clientId,
    title: draft.sportLabel,
    maxSpeed: maxSpeed(draft.sportKey),
    speedInKmh: distanceProfile(draft.sportKey).rate === 'speed',
    ...(goal && setup.goalKind === 'distance' ? { goalMeters: setup.goalM } : {}),
    ...(goal && setup.goalKind === 'duration' ? { goalSeconds: setup.goalS } : {}),
    steps:
      setup.mode === 'intervals'
        ? buildPlan(setup).map((step) => ({
            name: stepName(step, setup.reps),
            ...(step.meters ? { meters: step.meters } : { seconds: step.seconds }),
          }))
        : [],
  }
}

/** Gestes faits hors de l'app (`P,…,n`, `R,…,n`) et étapes en mètres finies (`E,…`), pas encore dans la séance. */
export function nativeEvents(lines: readonly string[], after: number): ActivityEvent[] {
  return lines.flatMap((line): ActivityEvent[] => {
    const [kind, time, origin] = line.split(',')
    const at = Number(time)
    if (!Number.isFinite(at) || at <= after) return []
    if (kind === 'E') return [{ type: 'mark', kind: STEP, at }]
    if (origin !== 'n') return []
    return kind === 'P' ? [{ type: 'pause', at }] : kind === 'R' ? [{ type: 'resume', at }] : []
  })
}

function stepPosition(draft: ActivityDraft, now: number) {
  const setup = readSetup(draft.setup, draft.sportKey)
  if (setup.mode !== 'intervals') return { index: 0, startedAt: 0 }
  const seconds = activeSeconds(draft.events, now)
  const { index, elapsed } = planPosition(buildPlan(setup), activityMarks(draft.events, STEP), seconds)
  return { index, startedAt: seconds - elapsed }
}

/** Heure du dernier départ, arrêt ou reprise. */
const lastSwitch = (draft: ActivityDraft) => draft.events.filter((event) => event.type !== 'mark').at(-1)?.at

const stepCount = (draft: ActivityDraft) => draft.events.filter((event) => event.type === 'mark' && event.kind === STEP).length

export function createGpsDriver(plugin: ActivityTrackerPlugin) {
  let current: Current | null = null
  let queue: Promise<unknown> = Promise.resolve()
  let pulling = false
  let replaying = false

  /** Appels natifs un par un, dans l'ordre des gestes. Un échec n'arrête jamais la séance. */
  function run(work: () => Promise<unknown>, onError?: () => void) {
    queue = queue.then(work).catch(() => onError?.())
    return queue
  }

  async function pull() {
    const target = current
    if (!target) return
    const { text, next } = await plugin.read({ sessionId: target.id, from: target.from })
    if (current !== target) return
    target.from = next
    const lines = text.split('\n')
    for (const line of lines) target.track.push(line)
    useGpsStore.setState(({ revision }) => ({ track: target.track, revision: revision + 1 }))
    save(target, lines)
  }

  function save({ id, track }: Current, lines: string[]) {
    const { draft, replay, setFields } = useActivityStore.getState()
    if (draft?.clientId !== id) return
    const before = gpsResult(draft)!
    const events =
      activityStatus(draft.events) === 'finished'
        ? []
        : nativeEvents(lines, Math.max(before.at, draft.events.at(-1)?.at ?? 0))
    if (events.length > 0) {
      replaying = true
      replay(events)
      replaying = false
    }
    const result = {
      m: Math.round(track.meters),
      laps: track.laps,
      gapM: Math.round(track.gapMeters),
      at: events.at(-1)?.at ?? before.at,
    }
    // Une écriture tous les 10 m suffit ; à la fin, le compte exact.
    const changed =
      events.length > 0 ||
      result.laps.length !== before.laps.length ||
      Math.abs(result.m - before.m) >= (activityStatus(draft.events) === 'finished' ? 1 : 10)
    if (changed) setFields({ gps: result })
  }

  function schedulePull() {
    if (pulling || !current) return
    pulling = true
    void run(async () => {
      pulling = false
      await pull()
    })
  }

  function start(draft: ActivityDraft) {
    const step = stepPosition(draft, Date.now())
    const last = lastSwitch(draft)
    void run(
      () =>
        plugin.start({
          configJson: JSON.stringify(trackerConfig(draft)),
          startedAt: activityStartedAt(draft.events),
          paused: activityStatus(draft.events) !== 'running',
          at: last ?? Date.now(),
          stepIndex: step.index,
          stepStartedAt: step.startedAt,
        }),
      () => useGpsStore.setState({ failed: true }),
    )
    schedulePull()
  }

  function stop(at?: number) {
    if (at !== undefined) void run(() => plugin.setPaused({ paused: true, at }))
    void run(() => plugin.stop())
    void run(pull)
  }

  function sync() {
    const { draft, savedId } = useActivityStore.getState()
    if (current && draft?.clientId !== current.id) {
      const { id } = current
      current = null
      void run(() => plugin.stop())
      // Séance abandonnée : son tracé part avec elle. Enregistrée : il reste pour le récap.
      if (savedId !== id) void run(() => plugin.remove({ sessionId: id }))
      useGpsStore.setState({ track: null, failed: false })
    }
    if (!draft || gpsMode(draft) === 'none') return
    const status = activityStatus(draft.events)
    const steps = stepCount(draft)
    const wanted = status !== 'finished' && gpsMode(draft) === 'on'
    if (!current) {
      current = { id: draft.clientId, track: new Track(maxSpeed(draft.sportKey)), from: 0, status, steps, stopped: !wanted }
      if (wanted) start(draft)
      else schedulePull()
      return
    }
    const last = lastSwitch(draft) ?? Date.now()
    if (!wanted && !current.stopped) {
      current.stopped = true
      stop(status === 'running' ? Date.now() : last)
    } else if (wanted && current.stopped) {
      // Revenu de l'écran de fin.
      current.stopped = false
      start(draft)
    } else if (wanted && status !== current.status) {
      void run(() => plugin.setPaused({ paused: status === 'paused', at: last }))
    }
    if (wanted && steps !== current.steps && !replaying) {
      const { index, startedAt } = stepPosition(draft, Date.now())
      void run(() => plugin.setStep({ index, startedAt }))
    }
    current.status = status
    current.steps = steps
  }

  return { sync, schedulePull, idle: () => queue }
}

let started = false

/** Une fois par lancement de l'app, dès qu'une séance GPS existe. */
export function startGpsDriver() {
  if (started) return
  started = true
  const driver = createGpsDriver(tracker())
  void tracker().addListener('trackUpdate', driver.schedulePull)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') driver.schedulePull()
  })
  useActivityStore.subscribe(driver.sync)
  driver.sync()
}
