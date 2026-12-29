import { useEffect, useRef } from 'react'

import { endSeconds, intervalPhase, type WodPlan } from '@/components/activity/formats/wod/plan'
import { playRestCountdownBeep } from '@/lib/workout/rest-timer-audio'
import { notifyRestComplete, notifyRestCountdownTick } from '@/lib/workout/timer-haptics'

/** Signal du moment : « 3 », « 2 », « 1 », ou le nom de la phase en cours. */
export function cueAt(plan: WodPlan, seconds: number, startsIn: number): string {
  if (startsIn > 0) return startsIn <= 3 ? String(startsIn) : 'wait'
  if (plan.type === 'tabata') {
    const { index, work, left } = intervalPhase(plan, seconds)
    return left <= 3 ? String(left) : `${work ? 'work' : 'rest'}:${index}`
  }
  const end = endSeconds(plan)
  const left = end === null ? Infinity : end - seconds
  return left <= 3 ? String(left) : 'run'
}

/** Bips et vibrations au changement de signal, jamais au premier affichage. */
export function useWodCues(plan: WodPlan, seconds: number, startsIn: number) {
  const cue = cueAt(plan, seconds, startsIn)
  const last = useRef(cue)
  useEffect(() => {
    if (last.current === cue) return
    last.current = cue
    if (cue === '3' || cue === '2' || cue === '1') {
      const second = Number(cue) as 1 | 2 | 3
      void playRestCountdownBeep(second).catch(() => undefined)
      notifyRestCountdownTick(second)
    } else if (cue !== 'wait' && cue !== '0') {
      notifyRestComplete()
    }
  }, [cue])
}
