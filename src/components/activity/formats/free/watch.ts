import {
  CLIMB,
  climbChoice,
  COUNT,
  countWords,
  draftClimbs,
  draftCount,
  draftHoles,
  gestureOf,
  HOLE,
  isSent,
  lastGesture,
  MAX_CLIMBS,
  MAX_COUNT,
  MAX_HOLES,
  STROKE,
} from '@/components/activity/formats/free/logic'
import type { WatchFormat } from '@/components/activity/watch'
import type { ActivityDraft } from '@/lib/activity/types'
import { pluralWord } from '@/lib/i18n/plural'

const OUTCOMES = [['top', 'Réussi'], ['flash', 'Flash'], ['fail', 'Raté']] as const

function sportView(draft: ActivityDraft) {
  switch (gestureOf(draft.sportKey)) {
    case 'climb': {
      const sent = draftClimbs(draft).filter(isSent).length
      const { mode, grade } = climbChoice(draft.fields)
      return {
        value: String(sent),
        label: pluralWord(sent, 'réussi'),
        detail: `${mode === 'bloc' ? 'Bloc' : 'Voie'}${grade ? ` ${grade}` : ' sans cotation'}`,
        actions: OUTCOMES.map(([id, label]) => ({ id: id as string, label: label as string })),
      }
    }
    case 'golf': {
      const holes = draftHoles(draft)
      return {
        value: String(holes.at(-1) ?? 0),
        label: `Trou ${holes.length}`,
        actions: [
          { id: STROKE, label: 'Coup' },
          { id: HOLE, label: 'Trou suivant' },
        ],
      }
    }
    case 'count': {
      const count = draftCount(draft)
      const { one, many, action } = countWords(draft.sportKey)
      return { value: String(count), label: pluralWord(count, one, many), actions: [{ id: COUNT, label: action }] }
    }
    default:
      return { actions: [] }
  }
}

export const freeWatch: WatchFormat = {
  view: ({ draft }) => {
    const view = sportView(draft)
    const undo = lastGesture(draft) === null ? [] : [{ id: 'undo', label: 'Annuler' }]
    return { ...view, actions: [...view.actions, ...undo] }
  },
  act: (id, { draft, mark, undoMark }) => {
    const gesture = gestureOf(draft.sportKey)
    if (id === 'undo') {
      const last = lastGesture(draft)
      if (last) undoMark(last)
    } else if (gesture === 'climb') {
      const outcome = OUTCOMES.find(([key]) => key === id)?.[0]
      if (outcome && draftClimbs(draft).length < MAX_CLIMBS) mark(CLIMB, { ...climbChoice(draft.fields), outcome })
    } else if (gesture === 'golf') {
      const holes = draftHoles(draft)
      const strokes = holes.at(-1) ?? 0
      if (id === STROKE && strokes < 99) mark(STROKE)
      if (id === HOLE && strokes > 0 && holes.length < MAX_HOLES) mark(HOLE)
    } else if (gesture === 'count' && id === COUNT && draftCount(draft) < MAX_COUNT) mark(COUNT)
  },
}
