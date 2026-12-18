import { createFileRoute } from '@tanstack/react-router'

import { CoachWeeklyReviewsPage } from '@/components/coach/insights/CoachWeeklyReviewsPage'

export const Route = createFileRoute('/coach/reviews/')({
  component: () => <CoachWeeklyReviewsPage />,
})
