import { ArrowRight, Check, Copy, X } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import { Pill } from '@/design-system'
import {
  useExerciseCatalogChanges,
  usePendingExerciseForks,
  useReviewExerciseFork,
  type PendingExerciseFork,
} from '@/hooks/useExerciseForks'
import {
  buildExerciseChangeSql,
  diffExerciseFork,
  type ExerciseForkDiffEntry,
} from '@/lib/workout/exercise-forks'
import { countLabel } from '@/lib/i18n/plural'

function DiffTable({ entries }: { entries: ExerciseForkDiffEntry[] }) {
  if (entries.length === 0) {
    return <p className="text-sm text-muted-foreground">Aucune différence avec l&apos;original.</p>
  }
  return (
    <dl className="space-y-1.5 text-sm" data-testid="exercise-fork-diff">
      {entries.map((entry) => (
        <div key={entry.field} className="grid grid-cols-[9rem_1fr] items-baseline gap-2">
          <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {entry.label}
          </dt>
          <dd className="flex flex-wrap items-center gap-1.5">
            <span className="text-muted-foreground line-through">{entry.before}</span>
            <ArrowRight className="size-3.5 text-muted-foreground" />
            <span className="font-semibold text-foreground">{entry.after}</span>
          </dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * Exercices du catalogue modifiés par des utilisateurs (copies locales).
 * « Valider » met à jour l'exercice de base pour tout le monde.
 */
export function AdminExerciseForksPanel() {
  const { data: forks = [], isLoading, error } = usePendingExerciseForks()
  const { data: changes = [] } = useExerciseCatalogChanges(20)
  const review = useReviewExerciseFork()
  const [message, setMessage] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  async function handleReview(fork: PendingExerciseFork, decision: 'approve' | 'reject') {
    setMessage(null)
    setActionError(null)
    try {
      await review.mutateAsync({ forkId: fork.id, decision })
      setMessage(
        decision === 'approve'
          ? `« ${fork.name_fr ?? fork.name} » est maintenant la version par défaut.`
          : 'Modification refusée : elle reste personnelle à son auteur.',
      )
    } catch (reviewError) {
      setActionError(
        reviewError instanceof Error ? reviewError.message : 'Impossible de traiter cette modification.',
      )
    }
  }

  async function copySql(sql: string) {
    try {
      await navigator.clipboard.writeText(sql)
      setMessage('SQL copié : collez-le dans une migration pour figer ce changement.')
    } catch {
      setActionError('Copie impossible dans ce navigateur.')
    }
  }

  const forksWithDiff = forks
    .filter((fork) => fork.forked_from)
    .map((fork) => ({ fork, diff: diffExerciseFork(fork.forked_from!, fork) }))
    .filter(({ diff }) => diff.length > 0)

  return (
    <div className="space-y-4">
      {message ? (
        <FeedbackMessage
          variant="success"
          className="rounded-xl border border-success/30 bg-success/10 px-4 py-3"
        >
          {message}
        </FeedbackMessage>
      ) : null}
      {actionError || error ? (
        <p className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {actionError ?? (error instanceof Error ? error.message : 'Chargement impossible.')}
        </p>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Exercices modifiés par les utilisateurs</CardTitle>
          <CardDescription>
            Chaque ligne est une copie perso qui diffère du catalogue. Valider applique la
            modification à l&apos;exercice d&apos;origine pour tous les utilisateurs.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Chargement…</p>
          ) : forksWithDiff.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune modification en attente.</p>
          ) : (
            forksWithDiff.map(({ fork, diff }) => (
              <div
                key={fork.id}
                className="space-y-3 rounded-xl bg-surface2 p-4"
                data-testid="exercise-fork-row"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">
                      {fork.forked_from?.name_fr ?? fork.forked_from?.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {fork.creator?.display_name
                        ? `Modifié par ${fork.creator.display_name}`
                        : 'Modifié par un utilisateur'}
                      {' · '}
                      {new Date(fork.created_at).toLocaleDateString('fr-FR')}
                    </p>
                  </div>
                  <Pill tone="accent">{countLabel(diff.length, 'changement')}</Pill>
                </div>
                <DiffTable entries={diff} />
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    className="rounded-full"
                    disabled={review.isPending}
                    onClick={() => void handleReview(fork, 'approve')}
                  >
                    <Check className="size-4" />
                    Valider pour tous
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="rounded-full"
                    disabled={review.isPending}
                    onClick={() => void handleReview(fork, 'reject')}
                  >
                    <X className="size-4" />
                    Refuser
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Historique des validations</CardTitle>
          <CardDescription>
            Les validations sont appliquées immédiatement en base. Pour les figer dans le dépôt
            (nouvel environnement, reset), copiez le SQL dans une migration.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {changes.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune validation pour l&apos;instant.</p>
          ) : (
            changes.map((change) => (
              <div key={change.id} className="space-y-2 rounded-xl bg-surface2 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">
                    {new Date(change.created_at).toLocaleString('fr-FR')}
                    {change.proposer?.display_name ? ` · proposé par ${change.proposer.display_name}` : ''}
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="rounded-full"
                    onClick={() => void copySql(buildExerciseChangeSql(change.exercise_id, change.after))}
                  >
                    <Copy className="size-4" />
                    Copier le SQL
                  </Button>
                </div>
                <DiffTable entries={diffExerciseFork(change.before, change.after)} />
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  )
}
