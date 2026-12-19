import { createFileRoute } from '@tanstack/react-router'

import { RoadmapView, type RoadmapSearch } from '@/components/marketing/roadmap/RoadmapView'

export const Route = createFileRoute('/_marketing/roadmap')({
  validateSearch: (search: Record<string, unknown>): RoadmapSearch => ({
    carte: typeof search.carte === 'string' && /^[a-z0-9-]{1,80}$/.test(search.carte) ? search.carte : undefined,
    envoyer: search.envoyer === 'idea' || search.envoyer === 'bug' ? search.envoyer : undefined,
  }),
  component: RoadmapPage,
})

function RoadmapPage() {
  const search = Route.useSearch()
  return <RoadmapView search={search} />
}
