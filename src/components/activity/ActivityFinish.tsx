import { useNavigate } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'

import { ActivityShell } from '@/components/activity/ActivityShell'
import { EffortScale } from '@/components/activity/EffortScale'
import { activityFormat } from '@/components/activity/formats/registry'
import { Button } from '@/components/ui/button'
import { useSaveActivity } from '@/hooks/useSaveActivity'
import { useActivityStore } from '@/lib/activity/activity-store'
import { formatClock } from '@/lib/activity/format'
import { activityDraftToSync } from '@/lib/activity/save'
import { activeSeconds, activityEndedAt } from '@/lib/activity/session'
import type { ActivityDraft } from '@/lib/activity/types'
import { requestConfirm } from '@/lib/ui/confirm-store'
import { describeActionError } from '@/lib/ui/query-error'

/** Fin de séance : ce que le chrono ne sait pas, puis le ressenti. */
export function ActivityFinish({ draft }: { draft: ActivityDraft }) {
  const { reopen, setFields, setPerceivedEffort, discard } = useActivityStore.getState()
  const navigate = useNavigate()
  const save = useSaveActivity(() => discard(true))
  const format = activityFormat(draft.format)
  const context = { sportKey: draft.sportKey, draft }
  const seconds = activeSeconds(draft.events, activityEndedAt(draft.events))
  const fieldsError = format.fieldsError?.(draft.fields, context) ?? null

  async function handleDiscard() {
    const confirmed = await requestConfirm({
      title: 'Supprimer cette séance ?',
      description: 'Elle ne sera pas enregistrée dans ton historique.',
      confirmLabel: 'Supprimer',
      cancelLabel: 'Garder',
      destructive: true,
    })
    if (!confirmed) return
    await discard()
    await navigate({ to: '/app/sessions', replace: true })
  }

  return (
    <ActivityShell color={format.color} testId="activity-finish">
      <div className="flex items-center gap-3">
        <Button type="button" variant="ghost" size="icon" aria-label="Revenir à la séance" onClick={reopen}>
          <ArrowLeft className="size-5" />
        </Button>
        <h1 className="text-xl font-bold">Séance terminée</h1>
      </div>

      <section className="flex items-center justify-between gap-4 rounded-[20px] bg-surface p-5">
        <p className="min-w-0 truncate text-base font-bold">{draft.sportLabel}</p>
        <p className="shrink-0 text-[28px] font-bold leading-none">
          {formatClock(seconds)}
        </p>
      </section>

      {format.Fields ? (
        <section className="rounded-[20px] bg-surface p-5">
          <format.Fields fields={draft.fields} onChange={setFields} seconds={seconds} {...context} />
        </section>
      ) : null}

      <EffortScale value={draft.perceivedEffort} onChange={setPerceivedEffort} />

      <div className="mt-auto space-y-2 pb-2">
        {save.error ? (
          <p role="alert" className="text-sm text-destructive">
            {describeActionError(save.error, 'Impossible d’enregistrer la séance. Elle reste sur ton téléphone.')}
          </p>
        ) : null}
        <Button
          type="button"
          variant="pill"
          disabled={save.isPending || fieldsError !== null}
          onClick={() => save.mutate(activityDraftToSync(draft, format.buildResult({ ...context, fields: draft.fields })))}
        >
          {save.isPending ? 'Enregistrement…' : 'Enregistrer'}
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="w-full text-destructive"
          disabled={save.isPending}
          onClick={() => void handleDiscard()}
        >
          Supprimer cette séance
        </Button>
      </div>
    </ActivityShell>
  )
}
