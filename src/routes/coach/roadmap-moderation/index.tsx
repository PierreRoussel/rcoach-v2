import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import { PageHeader, Pill } from '@/design-system'
import { useMyProfile } from '@/hooks/useProfile'
import { requireAdmin } from '@/lib/auth/guards'
import { graphqlRequest } from '@/lib/graphql/request'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { isAdminProfile } from '@/lib/profile/roles'
import { formatRelativeDate, type SubmissionKind } from '@/lib/roadmap/roadmap'
import {
  LIST_ROADMAP_SUBMISSIONS,
  SUBMISSION_STATUSES_BY_KIND,
  SUBMISSION_STATUS_LABELS,
  UPDATE_ROADMAP_SUBMISSION,
  type RoadmapSubmission,
  type SubmissionStatus,
} from '@/lib/roadmap/roadmap-api'

export const Route = createFileRoute('/coach/roadmap-moderation/')({
  beforeLoad: requireAdmin,
  component: RoadmapModerationPage,
})

function RoadmapModerationPage() {
  const { nhost } = useAuth()
  const { data: profile } = useMyProfile()
  const isAdmin = isAdminProfile(profile)
  const [kind, setKind] = useState<SubmissionKind>('idea')
  const [onlyOpen, setOnlyOpen] = useState(true)
  const query = useQuery({
    queryKey: ['roadmap', 'admin-submissions', kind],
    enabled: isAdmin,
    queryFn: async () =>
      (await graphqlRequest<{ roadmap_submissions: RoadmapSubmission[] }>(nhost, LIST_ROADMAP_SUBMISSIONS, { kind }))
        .roadmap_submissions,
  })
  const rows = (query.data ?? []).filter((row) => !onlyOpen || row.status === 'received' || row.status === 'in_progress')

  return (
    <div className="space-y-6" data-testid="roadmap-moderation">
      <PageHeader
        eyebrow="Administration"
        title="Roadmap : idées et bugs"
        description="Idées proposées et bugs signalés depuis la page publique /roadmap. Le statut et la réponse sont visibles par l’auteur dans « Mes contributions »."
      />
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone={kind === 'idea' ? 'solid-primary' : 'default'} onClick={() => setKind('idea')}>
          Idées
        </Pill>
        <Pill tone={kind === 'bug' ? 'solid-primary' : 'default'} onClick={() => setKind('bug')}>
          Bugs
        </Pill>
        <label className="ml-auto flex items-center gap-2 text-sm text-text2">
          <input type="checkbox" checked={onlyOpen} onChange={(event) => setOnlyOpen(event.target.checked)} />
          À traiter seulement
        </label>
      </div>

      {query.isError ? (
        <p className="text-sm text-destructive">Impossible de charger les envois : {query.error.message}</p>
      ) : rows.length === 0 && !query.isLoading ? (
        <p className="rounded-2xl bg-surface p-6 text-sm text-text2">Rien à traiter pour l’instant.</p>
      ) : null}

      <ul className="flex flex-col gap-3">
        {rows.map((row) => (
          <SubmissionRow key={row.id} row={row} />
        ))}
      </ul>
    </div>
  )
}

function SubmissionRow({ row }: { row: RoadmapSubmission }) {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<SubmissionStatus>(row.status)
  const [response, setResponse] = useState(row.response)
  const save = useMutation({
    mutationFn: () => graphqlRequest(nhost, UPDATE_ROADMAP_SUBMISSION, { id: row.id, status, response: response.trim() }),
    onSuccess: () => {
      toast.success('Envoi mis à jour.')
      void queryClient.invalidateQueries({ queryKey: ['roadmap', 'admin-submissions'] })
    },
    onError: (error) => toast.error(error.message),
  })

  return (
    <li className="flex flex-col gap-3 rounded-2xl bg-surface p-4 md:p-5">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="font-bold">{row.title}</h2>
        <span className="text-sm text-text3">{formatRelativeDate(row.created_at)}</span>
        <span className="ml-auto rounded-full bg-surface2 px-2.5 py-0.5 text-xs font-bold text-text2">
          {SUBMISSION_STATUS_LABELS[row.status]}
        </span>
      </div>
      {row.description ? <p className="whitespace-pre-line text-sm text-text2">{row.description}</p> : null}
      {row.kind === 'bug' ? (
        <dl className="grid gap-1 text-sm text-text2 sm:grid-cols-2">
          {row.expected ? (
            <div className="sm:col-span-2">
              <dt className="inline font-semibold">Attendu : </dt>
              <dd className="inline">{row.expected}</dd>
            </div>
          ) : null}
          <div>
            <dt className="inline font-semibold">Écran : </dt>
            <dd className="inline">{row.screen || 'non précisé'}</dd>
          </div>
          <div>
            <dt className="inline font-semibold">Plateforme : </dt>
            <dd className="inline">
              {row.platform} · v{row.app_version}
            </dd>
          </div>
        </dl>
      ) : (
        <p className="text-sm text-text3">Catégorie : {row.category}</p>
      )}
      <div className="grid gap-2 md:grid-cols-[220px_1fr_auto] md:items-start">
        <label htmlFor={`status-${row.id}`} className="flex flex-col gap-1 text-sm font-semibold">
          Statut
          <NativeSelect id={`status-${row.id}`} value={status} onChange={(event) => setStatus(event.target.value as SubmissionStatus)}>
            {SUBMISSION_STATUSES_BY_KIND[row.kind].map((value) => (
              <option key={value} value={value}>
                {SUBMISSION_STATUS_LABELS[value]}
              </option>
            ))}
          </NativeSelect>
        </label>
        <label htmlFor={`response-${row.id}`} className="flex flex-col gap-1 text-sm font-semibold">
          Réponse à l’auteur
          <Textarea id={`response-${row.id}`} value={response} onChange={(event) => setResponse(event.target.value)} rows={2} maxLength={1000} />
        </label>
        <Button type="button" size="sm" className="px-5 md:mt-6" disabled={save.isPending} onClick={() => save.mutate()}>
          Enregistrer
        </Button>
      </div>
    </li>
  )
}
