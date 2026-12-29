import { createFileRoute } from '@tanstack/react-router'

import { PublicClassPage } from '@/components/group-class/public/PublicClassPage'
import { isUuid } from '@/lib/group-class/urls'

type PublicClassSearch = { seance?: string; confirmer?: 1 }

export const Route = createFileRoute('/cours/$token')({
  validateSearch: (search: Record<string, unknown>): PublicClassSearch => ({
    ...(isUuid(search.seance) ? { seance: search.seance } : {}),
    ...(Number(search.confirmer) === 1 ? { confirmer: 1 as const } : {}),
  }),
  component: PublicClassRoute,
})

function PublicClassRoute() {
  const { token } = Route.useParams()
  const { seance, confirmer } = Route.useSearch()
  return <PublicClassPage key={token} token={token} sessionId={seance ?? null} returning={confirmer === 1} />
}
