import { Link } from '@tanstack/react-router'
import { format, parseISO } from 'date-fns'
import { fr } from 'date-fns/locale'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { useUpdateSetRpe } from '@/hooks/useUpdateSetRpe'
import {
  CAPACITY_WINDOW_DAYS,
  type RepCapacity,
  type RepEvidenceSet,
} from '@/lib/stats/bodyweight-capacity'
import { formatReps } from '@/lib/stats/exercise-metric'
import { describeActionError } from '@/lib/ui/query-error'

type RepCapacityCardProps = {
  capacity: RepCapacity
  /** Série dont on demande l'effort ; null si la question n'a pas lieu d'être. */
  question: RepEvidenceSet | null
  /** Meilleure série sans charge de la période affichée. */
  periodBestReps: number | null
}

const RESERVE_CHOICES = [
  { label: '0', rpe: 10 },
  { label: '1', rpe: 9 },
  { label: '2', rpe: 8 },
  { label: '3', rpe: 7 },
  { label: '4 et plus', rpe: 6 },
] as const

const decimal = (value: number) => value.toLocaleString('fr-FR', { maximumFractionDigits: 1 })
const shortDate = (iso: string) => format(parseISO(iso), 'd MMM', { locale: fr })

function describeSource({ reps, addedKg, rpe, setType, date }: RepEvidenceSet): string {
  const load = addedKg > 0 ? ` à +${decimal(addedKg)} kg` : ''
  const effort = setType === 'failure' ? ' à l’échec' : rpe != null ? ` à RPE ${decimal(rpe)}` : ''
  return `${formatReps(reps)}${load}${load && effort ? ',' : ''}${effort}, ${shortDate(date)}`
}

function describeCapacity(capacity: RepCapacity, periodBestReps: number | null) {
  switch (capacity.status) {
    case 'tested':
      return {
        value: formatReps(capacity.reps),
        detail: `Réalisé le ${shortDate(capacity.source.date)}`,
      }
    case 'estimated':
      return {
        value: `≈ ${formatReps(capacity.reps)}`,
        detail: `Entre ${capacity.low} et ${capacity.high} · d’après ${describeSource(capacity.source)}`,
      }
    case 'at_least':
      return {
        value: `Au moins ${formatReps(capacity.reps)}`,
        detail: `D’après ${describeSource(capacity.source)}`,
      }
    case 'none':
      return {
        value: 'Pas de série récente',
        detail: `Aucune série depuis ${CAPACITY_WINDOW_DAYS} jours.${
          periodBestReps != null ? ` Meilleure de la période : ${formatReps(periodBestReps)}.` : ''
        }`,
      }
  }
}

function EffortQuestion({ set }: { set: RepEvidenceSet }) {
  const updateRpe = useUpdateSetRpe()

  return (
    <div className="space-y-2" role="group" aria-labelledby="rep-capacity-question">
      <p id="rep-capacity-question" className="text-sm font-semibold">
        Il te restait combien de reps après ta série de {set.reps} ?
      </p>
      <div className="flex flex-wrap gap-2">
        {RESERVE_CHOICES.map(({ label, rpe }) => (
          <Button
            key={rpe}
            type="button"
            variant="tonal"
            className="min-h-11 min-w-11 px-4"
            disabled={updateRpe.isPending}
            onClick={() => updateRpe.mutate({ id: set.id, rpe })}
          >
            {label}
          </Button>
        ))}
      </div>
      {updateRpe.error ? (
        <p role="alert" className="text-sm text-destructive">
          {describeActionError(updateRpe.error, 'Réponse non enregistrée. Réessaie.')}
        </p>
      ) : null}
    </div>
  )
}

/** Max de reps en une série : réalisé, estimé ou simple plancher, jamais confondus. */
export function RepCapacityCard({ capacity, question, periodBestReps }: RepCapacityCardProps) {
  const isOnline = useOnlineStatus()
  const { value, detail } = describeCapacity(capacity, periodBestReps)

  return (
    <Card data-testid="rep-capacity-card" data-status={capacity.status}>
      <CardHeader>
        <CardTitle className="font-display font-black">Max de reps</CardTitle>
        <CardDescription>En une série, sans pause.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1">
          <p className="font-display text-3xl font-black leading-none">{value}</p>
          <p className="text-sm text-muted-foreground">{detail}</p>
        </div>
        {question && isOnline ? <EffortQuestion key={question.id} set={question} /> : null}
        <Link
          to="/help/athlete/$slug"
          params={{ slug: 'historique-records' }}
          className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-accent underline-offset-2 hover:underline"
        >
          Comment c’est calculé
        </Link>
      </CardContent>
    </Card>
  )
}
