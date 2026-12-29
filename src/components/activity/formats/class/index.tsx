import { ClassFields } from '@/components/activity/formats/class/ClassFields'
import { ClassLive, ClassLiveAction } from '@/components/activity/formats/class/ClassLive'
import { ClassHeadline, ClassRecap } from '@/components/activity/formats/class/ClassRecap'
import { Flower } from '@/components/activity/formats/class/Flower'
import { buildClassResult, classInfo, classSummary, styleLabel } from '@/components/activity/formats/class/logic'
import type { ActivityFormatDefinition } from '@/components/activity/formats/contract'

export const classFormat: ActivityFormatDefinition = {
  format: 'class',
  color: 'var(--sage)',
  Live: ClassLive,
  LiveAction: ClassLiveAction,
  Fields: ClassFields,
  Imprint: ({ activity, size }) => (
    <div style={{ width: size, height: size }}>
      <Flower zones={classInfo(activity).zones} seconds={activity.moving_seconds} />
    </div>
  ),
  Headline: ClassHeadline,
  Recap: ClassRecap,
  buildResult: buildClassResult,
  summary: classSummary,
  stats: (activity) => {
    const style = styleLabel(activity)
    return style ? [{ label: 'Style', value: style }] : []
  },
}
