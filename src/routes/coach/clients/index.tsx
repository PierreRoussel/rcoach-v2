import { createFileRoute } from '@tanstack/react-router'

import { CoachClientsPage } from '@/components/coach/CoachClientsPage'

export const Route = createFileRoute('/coach/clients/')({
  component: CoachClientsPage,
})
