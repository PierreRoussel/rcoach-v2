import type { CSSProperties } from 'react'

import { activityFormat } from '@/components/activity/formats/registry'
import type { ActivityView } from '@/lib/activity/types'

/** L'empreinte d'une séance, à la couleur de son format. */
export function ActivityImprint({ activity, size }: { activity: ActivityView; size: number }) {
  const { Imprint, color } = activityFormat(activity.format)
  return (
    <span className="grid shrink-0 place-items-center" style={{ '--sport': color, width: size } as CSSProperties}>
      <Imprint activity={activity} size={size} />
    </span>
  )
}
