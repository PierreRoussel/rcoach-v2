import { createFileRoute, notFound } from '@tanstack/react-router'

import { LivePage } from '@/components/group-class/live/LivePage'
import { isUuid } from '@/lib/group-class/urls'

export const Route = createFileRoute('/live/$sessionId')({
  beforeLoad: ({ params }) => {
    if (!isUuid(params.sessionId)) throw notFound()
  },
  component: LiveRoute,
})

function LiveRoute() {
  const { sessionId } = Route.useParams()
  return <LivePage key={sessionId} sessionId={sessionId} />
}
