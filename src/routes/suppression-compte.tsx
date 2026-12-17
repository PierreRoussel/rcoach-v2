import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/suppression-compte')({
  beforeLoad: () => {
    throw redirect({ to: '/legal/suppression-compte' })
  },
})
