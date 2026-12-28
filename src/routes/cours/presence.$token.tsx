import { createFileRoute } from '@tanstack/react-router'

import { CheckInPage } from '@/components/group-class/public/CheckInPage'

export const Route = createFileRoute('/cours/presence/$token')({
  component: CheckInRoute,
})

function CheckInRoute() {
  const { token } = Route.useParams()
  return <CheckInPage key={token} token={token} />
}
