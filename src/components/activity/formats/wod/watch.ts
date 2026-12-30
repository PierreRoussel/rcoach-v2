import { pressRound, ROUND } from '@/components/activity/formats/wod/logic'
import {
  endSeconds,
  intervalPhase,
  isStepped,
  moveText,
  planLabel,
  readPlan,
  targetMarks,
} from '@/components/activity/formats/wod/plan'
import type { WatchFormat, WatchViewProps } from '@/components/activity/watch'
import { activityMarks } from '@/lib/activity/session'
import { countLabel } from '@/lib/i18n/plural'

function read({ draft }: Pick<WatchViewProps, 'draft'>) {
  const plan = readPlan(draft.setup)
  const marks = activityMarks(draft.events, ROUND)
  return { plan, done: marks.length, lastAt: marks.at(-1)?.t ?? 0, target: targetMarks(plan) }
}

export const wodWatch: WatchFormat = {
  view: ({ draft, seconds }) => {
    const { plan, done, target } = read({ draft })
    if (plan.type === 'tabata') {
      const { index, work, left } = intervalPhase(plan, seconds)
      const move = plan.moves[index % Math.max(1, plan.moves.length)]
      return {
        label: `${work ? 'Effort' : 'Repos'} ${index + 1} sur ${plan.sets}`,
        detail: work && move ? moveText(move, 0) : undefined,
        countdownEnd: seconds + left,
        actions: [],
      }
    }
    const stepped = isStepped(plan)
    const step = Math.min(done + 1, target ?? 0)
    const end = plan.type === 'amrap' ? endSeconds(plan) : null
    const undo = done > 0 ? [{ id: 'undo', label: stepped ? 'Annuler l’étape' : 'Annuler le tour' }] : []
    return {
      value: target === null ? countLabel(done, 'tour', 'tours') : undefined,
      label: target === null ? plan.name || planLabel(plan) : `${stepped ? 'Étape' : 'Tour'} ${step} sur ${target}`,
      detail: stepped ? moveText(plan.moves[step - 1]!, 0) : undefined,
      countdownEnd: end !== null && seconds < end ? end : undefined,
      actions: [
        {
          id: ROUND,
          label: target !== null && done >= target - 1 ? 'Fini !' : stepped ? 'Étape finie' : 'Tour fini',
        },
        ...undo,
      ],
    }
  },
  act: (id, { draft, seconds, mark, undoMark, finish }) => {
    const { plan, done, lastAt, target } = read({ draft })
    if (plan.type === 'tabata') return
    if (id === 'undo') undoMark(ROUND)
    if (id === ROUND) pressRound({ target, done, current: seconds - lastAt }, () => mark(ROUND), finish)
  },
}
