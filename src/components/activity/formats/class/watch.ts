import { MOMENT } from '@/components/activity/formats/class/logic'
import type { WatchFormat } from '@/components/activity/watch'
import { activityMarks } from '@/lib/activity/session'
import { countLabel } from '@/lib/i18n/plural'

export const classWatch: WatchFormat = {
  view: ({ draft }) => {
    const moments = activityMarks(draft.events, MOMENT).length
    return {
      label: moments > 0 ? countLabel(moments, 'moment marqué', 'moments marqués') : undefined,
      actions: [
        { id: MOMENT, label: 'Marquer' },
        ...(moments > 0 ? [{ id: 'undo', label: 'Annuler le moment' }] : []),
      ],
    }
  },
  act: (id, { mark, undoMark }) => {
    if (id === MOMENT) mark(MOMENT)
    if (id === 'undo') undoMark(MOMENT)
  },
}
