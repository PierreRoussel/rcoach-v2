import { useEffect, useRef, useState } from 'react'

import {
  createSnapshotPublishGate,
  publishThroughGate,
  sameWatchStatus,
  WATCH_CONNECTED_POLL_MS,
  WATCH_SEARCH_POLL_MS,
} from '@/lib/wear/snapshot-publish-gate'
import {
  buildIdleWorkoutSnapshot,
  buildWorkoutSnapshot,
  isStaleWatchSetCommand,
  sanitizeWatchSetEdits,
  type WatchCommand,
} from '@/lib/wear/workout-sync-protocol'
import {
  formatWearWatchStatusLabel,
  getWearWatchStatus,
  launchWearWorkoutApp,
  promptWearAppInstall,
  publishWorkoutSnapshot,
  subscribeToWatchCommands,
  type WearWatchStatus,
} from '@/lib/wear/wear-bridge'
import {
  buildCircuitSteps,
  getStepLabel,
  findNextStepIndexAfter,
} from '@/lib/workout/workout-circuit'
import { useActiveWorkoutStore } from '@/lib/workout/active-store'

export function useWearWorkoutSync(enabled = true) {
  const [watchStatus, setWatchStatus] = useState<WearWatchStatus>({
    available: false,
    paired: false,
    hasRcoachWear: false,
  })
  const syncActiveRef = useRef(false)
  const launchedSessionRef = useRef<string | null>(null)
  // Évite de réécrire le Data Layer (et de re-rendre la page) à chaque tick du store.
  const publishGateRef = useRef(createSnapshotPublishGate())
  const watchAvailable = watchStatus.available

  useEffect(() => {
    if (!enabled) {
      setWatchStatus({
        available: false,
        paired: false,
        hasRcoachWear: false,
      })
      return
    }

    let cancelled = false
    const publishGate = publishGateRef.current
    let unsubscribeCommands: (() => void) | undefined

    async function ensureWatchSync() {
      const status = await getWearWatchStatus()
      if (cancelled) {
        return status.available
      }

      // Même statut : on garde l'objet courant (pas de re-rendu de la séance active).
      setWatchStatus((current) => (sameWatchStatus(current, status) ? current : status))

      if (status.available && !syncActiveRef.current) {
        unsubscribeCommands = await subscribeToWatchCommands(handleWatchCommand)
        syncActiveRef.current = true
        await publishCurrentSnapshot({ force: true })
      }

      if (!status.available && syncActiveRef.current) {
        unsubscribeCommands?.()
        unsubscribeCommands = undefined
        syncActiveRef.current = false
        publishGate.reset()
      }

      return status.available
    }

    // Interrogation rapide tant que la montre n'est pas trouvée, espacée ensuite.
    let pollTimer: ReturnType<typeof setTimeout> | undefined
    async function poll() {
      const available = await ensureWatchSync().catch(() => false)
      if (cancelled) return
      pollTimer = setTimeout(
        () => void poll(),
        available ? WATCH_CONNECTED_POLL_MS : WATCH_SEARCH_POLL_MS,
      )
    }
    void poll()

    const unsubscribeStore = useActiveWorkoutStore.subscribe(() => {
      if (syncActiveRef.current) {
        void publishCurrentSnapshot()
      }
    })

    return () => {
      cancelled = true
      if (pollTimer) {
        clearTimeout(pollTimer)
      }
      unsubscribeStore()
      unsubscribeCommands?.()
      syncActiveRef.current = false
      publishGate.reset()
    }
  }, [enabled])

  async function publishCurrentSnapshot(options?: { force?: boolean }) {
    const state = useActiveWorkoutStore.getState()
    const steps = buildCircuitSteps(state.exercises)
    const currentStep = steps[state.activeStepIndex] ?? null
    const nextIndex = findNextStepIndexAfter(steps, state.exercises, state.lastCompletedStep)
    const nextStepLabel = getStepLabel(
      state.exercises,
      nextIndex != null ? steps[nextIndex] ?? null : null,
    )

    const snapshot = state.startedAt
      ? buildWorkoutSnapshot(
          {
            title: state.title,
            startedAt: state.startedAt,
            defaultRestSeconds: state.defaultRestSeconds,
            exercises: state.exercises,
            activeStepIndex: state.activeStepIndex,
            isResting: state.isResting,
            restSecondsLeft: state.restSecondsLeft,
            restTargetSeconds: state.restTargetSeconds,
          },
          {
            steps,
            currentStep,
            nextStepLabel,
          },
        )
      : buildIdleWorkoutSnapshot()

    if (
      !(await publishThroughGate(
        publishGateRef.current,
        snapshot,
        publishWorkoutSnapshot,
        options?.force,
      ))
    ) {
      return
    }

    if (snapshot.sessionId) {
      if (launchedSessionRef.current !== snapshot.sessionId) {
        launchedSessionRef.current = snapshot.sessionId
        void launchWearWorkoutApp()
      }
    } else {
      launchedSessionRef.current = null
    }

    setWatchStatus((current) => (current.available ? current : { ...current, available: true }))
  }

  async function handleWatchCommand(command: WatchCommand) {
    const state = useActiveWorkoutStore.getState()

    switch (command.type) {
      case 'completeStep':
      case 'logSet': {
        if (isStaleWatchSetCommand(command, state)) {
          // RS-P1-04 : commande en retard → ignorée, la montre reçoit l'état réel.
          await publishCurrentSnapshot({ force: true })
          return
        }

        // P2-07 : RPE et type de série édités sur la montre, bornés ici.
        const edits = sanitizeWatchSetEdits(command)
        await state.completeStep(command.exerciseIndex, command.setIndex, {
          weightKg: command.weightKg,
          reps: command.reps,
          rpe: edits.rpe,
          setType: edits.setType,
        })
        break
      }
      case 'adjustRest':
        state.adjustRest(command.deltaSeconds)
        break
      case 'skipRest':
        state.skipRest()
        break
      case 'nextExercise': {
        const steps = buildCircuitSteps(state.exercises)
        const next = Math.min(state.activeStepIndex + 1, Math.max(steps.length - 1, 0))
        state.goToStep(next)
        break
      }
      case 'prevExercise': {
        const prev = Math.max(state.activeStepIndex - 1, 0)
        state.goToStep(prev)
        break
      }
      case 'ping':
        await publishCurrentSnapshot({ force: true })
        break
    }
  }

  return {
    watchAvailable,
    watchStatus,
    watchStatusLabel: formatWearWatchStatusLabel(watchStatus),
    needsWearInstall: watchStatus.paired && !watchStatus.hasRcoachWear,
    promptWearInstall: promptWearAppInstall,
  }
}
