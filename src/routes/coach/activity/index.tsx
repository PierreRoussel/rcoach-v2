import { createFileRoute } from '@tanstack/react-router'

import { CoachActivityPage } from '@/components/coach/activity/CoachActivityPage'

export const Route = createFileRoute('/coach/activity/')({
  component: CoachActivityPage,
})
