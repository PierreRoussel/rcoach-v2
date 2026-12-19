import { useQuery } from '@tanstack/react-query'

import { graphqlRequest } from '@/lib/graphql/request'
import { useAuth } from '@/lib/nhost/AuthProvider'
import {
  GET_MY_ROADMAP_SUBMISSIONS,
  SUBMISSION_STATUS_LABELS,
  type RoadmapSubmission,
} from '@/lib/roadmap/roadmap-api'
import { formatRelativeDate } from '@/lib/roadmap/roadmap'

/** Idées et bugs envoyés par l'utilisateur, avec leur statut et la réponse de l'équipe. */
export function MyRoadmapContributions() {
  const { nhost, user } = useAuth()
  const query = useQuery({
    queryKey: ['roadmap', 'my-submissions', user?.id],
    enabled: Boolean(user?.id),
    retry: 1,
    queryFn: async () =>
      (
        await graphqlRequest<{ roadmap_submissions: RoadmapSubmission[] }>(nhost, GET_MY_ROADMAP_SUBMISSIONS, {
          userId: user!.id,
        })
      ).roadmap_submissions,
  })
  const rows = query.data ?? []
  if (rows.length === 0) return null

  return (
    <section className="mt-10 max-w-2xl" aria-labelledby="roadmap-mine" data-testid="roadmap-my-contributions">
      <h2 id="roadmap-mine" className="text-xl font-extrabold">
        Mes contributions
      </h2>
      <ul className="mt-3 flex flex-col gap-2">
        {rows.map((row) => (
          <li key={row.id} className="rounded-2xl bg-surface p-4">
            <p className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-bold">{row.kind === 'idea' ? 'Idée' : 'Bug'}</span>
              <span className="text-text3">{formatRelativeDate(row.created_at)}</span>
              <span className="ml-auto rounded-full bg-surface2 px-2.5 py-0.5 text-xs font-bold text-text2">
                {SUBMISSION_STATUS_LABELS[row.status]}
              </span>
            </p>
            <p className="mt-1 font-semibold">{row.title}</p>
            {row.response ? <p className="mt-1 text-sm text-text2">Réponse de l’équipe : {row.response}</p> : null}
          </li>
        ))}
      </ul>
    </section>
  )
}
