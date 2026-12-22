import { Link } from '@tanstack/react-router'
import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { Share2 } from 'lucide-react'
import { lazy, Suspense, useState, type ReactNode } from 'react'

import {
  StrengthProfileDrawer,
  type StrengthProfileMode,
} from '@/components/strength/StrengthProfileDrawer'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import { Skeleton } from '@/components/ui/skeleton'
import { DisplayExerciseName } from '@/components/workout/DisplayExerciseName'
import { useStrengthLevel } from '@/hooks/useStrengthLevel'
import {
  formatStrengthKg,
  STRENGTH_LEVELS,
  STRENGTH_LIFT_EXERCISES,
  STRENGTH_LIFT_LABELS,
  STRENGTH_LIFTS,
  strengthLiftOf,
  strengthRankingLabel,
  type StrengthLevels,
  type StrengthLiftResult,
  type StrengthRating,
  type StrengthSet,
} from '@/lib/strength/strength-level'
import { hasStrengthLevel } from '@/lib/strength/strength-story'
import { cn } from '@/lib/utils'

// html-to-image et la story ne sont chargés qu'à l'ouverture du partage.
const StrengthShareDialog = lazy(() =>
  import('@/components/strength/StrengthShareDialog').then((module) => ({
    default: module.StrengthShareDialog,
  })),
)

const LINK_CLASS =
  'inline-flex min-h-11 items-center font-semibold text-brand-accent underline-offset-2 hover:underline'

function shortDate(iso: string) {
  return format(new Date(iso), 'd MMM', { locale: fr })
}

function describeSet(set: Pick<StrengthSet, 'weightKg' | 'reps' | 'date'>) {
  return `${formatStrengthKg(set.weightKg)}\u00a0kg × ${set.reps}, ${shortDate(set.date)}`
}

function LevelSegments({ levelIndex }: { levelIndex: number }) {
  return (
    <div className="flex gap-1" aria-hidden data-testid="strength-segments">
      {STRENGTH_LEVELS.map((level, index) => (
        <span
          key={level.id}
          className={cn('h-2 flex-1 rounded-full', index <= levelIndex ? 'bg-accent-ui' : 'bg-surface2')}
        />
      ))}
    </div>
  )
}

function LevelRow({
  title,
  testId,
  rating,
  oneRm,
  origin,
}: {
  title: string
  testId: string
  rating: StrengthRating | null
  oneRm?: string
  origin: ReactNode
}) {
  const ranking = rating ? strengthRankingLabel(rating.percentile) : null
  return (
    <li className="space-y-2" data-testid={testId}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold">{title}</p>
          <p className="text-xs text-text2">{origin}</p>
        </div>
        {oneRm ? (
          <div className="shrink-0 text-right">
            {rating ? <p className="text-sm font-bold text-brand-accent">{rating.label}</p> : null}
            <p className="text-xs text-text2 tabular-nums">{oneRm}</p>
          </div>
        ) : null}
      </div>
      {rating ? (
        <>
          <LevelSegments levelIndex={rating.levelIndex} />
          <p className="text-xs text-text2 tabular-nums">
            {rating.next
              ? `${rating.next.label} à ${formatStrengthKg(rating.next.kg)}\u00a0kg`
              : 'Niveau maximal'}
            {ranking ? ` · ${ranking} de votre gabarit` : null}
          </p>
        </>
      ) : null}
    </li>
  )
}

function LiftRow({
  title,
  testId,
  result,
  referenceName,
}: {
  title: string
  testId: string
  result: StrengthLiftResult | null
  /** Exercice attendu : une série faite sur une variante est nommée. */
  referenceName: string
}) {
  if (!result) {
    return <LevelRow title={title} testId={testId} rating={null} origin="Pas encore de série" />
  }
  return (
    <LevelRow
      title={title}
      testId={testId}
      rating={result.rating}
      oneRm={`1RM ${result.reps === 1 ? 'réalisé' : 'estimé'}\u00a0: ${formatStrengthKg(result.oneRmKg)}\u00a0kg`}
      origin={
        <>
          {result.catalogName !== referenceName ? (
            <>
              <DisplayExerciseName name={result.exercise.name} exerciseId={result.exercise.id} />
              {' · '}
            </>
          ) : null}
          {describeSet(result)}
        </>
      }
    />
  )
}

function referencesLabel(levels: StrengthLevels) {
  const lightest = levels.bodyweightsKg[0]
  const heaviest = levels.bodyweightsKg.at(-1)
  if (!levels.sex || lightest == null || heaviest == null) {
    return null
  }
  const weights =
    lightest === heaviest
      ? formatStrengthKg(lightest)
      : `${formatStrengthKg(lightest)} à ${formatStrengthKg(heaviest)}`
  return `Repères\u00a0: ${levels.sex === 'female' ? 'femmes' : 'hommes'}, ${weights}\u00a0kg`
}

type StrengthLevelCardProps = {
  /** Page d'un exercice : seule la ligne de son mouvement est affichée. */
  exerciseCatalogName?: string
}

/** Bloc « Niveau de force », gratuit : à placer hors de `PremiumGate`. */
export function StrengthLevelCard({ exerciseCatalogName }: StrengthLevelCardProps) {
  const state = useStrengthLevel()
  const [profileOpen, setProfileOpen] = useState(false)
  const [profileMode, setProfileMode] = useState<StrengthProfileMode>('missing')
  const [shareOpen, setShareOpen] = useState(false)
  // Le tiroir reste monté après la première ouverture, le temps de son animation de fermeture.
  const [shareRequested, setShareRequested] = useState(false)
  const onlyLift = exerciseCatalogName ? strengthLiftOf(exerciseCatalogName) : null

  function openProfile(mode: StrengthProfileMode) {
    setProfileMode(mode)
    setProfileOpen(true)
  }

  function renderLevels(levels: StrengthLevels) {
    const lifts = onlyLift ? [onlyLift] : STRENGTH_LIFTS
    const hasSets = lifts.some((lift) => levels.lifts[lift])
    const ignored = levels.ignored.filter((set) => lifts.includes(set.lift))
    const references = referencesLabel(levels)
    const incomplete = levels.missing.sex || levels.missing.weight

    return (
      <>
        {hasSets ? (
          <ul className="space-y-5">
            {lifts.map((lift) => (
              <LiftRow
                key={lift}
                title={STRENGTH_LIFT_LABELS[lift]}
                testId={`strength-row-${lift}`}
                result={levels.lifts[lift]}
                referenceName={exerciseCatalogName ?? STRENGTH_LIFT_EXERCISES[lift][0]!}
              />
            ))}
            {!onlyLift && levels.total ? (
              <LevelRow
                title={STRENGTH_LIFT_LABELS.total}
                testId="strength-row-total"
                rating={levels.total.rating}
                oneRm={`${formatStrengthKg(levels.total.oneRmKg)}\u00a0kg`}
                origin="Somme des trois 1RM"
              />
            ) : null}
          </ul>
        ) : (
          <p className="text-sm text-text2">
            Enregistrez une série de 1 à 10 répétitions à la barre au squat, au développé couché ou
            au soulevé de terre.
          </p>
        )}

        {ignored.length > 0 ? (
          <ul className="text-sm text-text2">
            {ignored.slice(0, 3).map((set) => (
              <li key={set.id}>
                Une série semble erronée&nbsp;: {describeSet(set)}.{' '}
                <Link to="/app/workouts/$workoutId" params={{ workoutId: set.workoutId }} className={LINK_CLASS}>
                  Voir la séance
                </Link>
              </li>
            ))}
          </ul>
        ) : null}

        {levels.isMinor ? (
          <p className="text-sm text-text2">Le niveau de force est disponible à partir de 18 ans.</p>
        ) : null}

        {!levels.isMinor && hasSets && incomplete ? (
          <Button type="button" variant="pill" onClick={() => openProfile('missing')}>
            Compléter pour voir mon niveau
          </Button>
        ) : null}

        {!onlyLift && hasStrengthLevel(levels) ? (
          <Button
            type="button"
            variant="pill"
            onClick={() => {
              setShareRequested(true)
              setShareOpen(true)
            }}
          >
            <Share2 className="size-4" aria-hidden />
            Partager mon niveau
          </Button>
        ) : null}

        <div className="text-xs text-text2">
          {references ? (
            <p>
              {references} ·{' '}
              <button type="button" className={LINK_CLASS} onClick={() => openProfile('edit')}>
                Modifier
              </button>
            </p>
          ) : null}
          {levels.staleWeighInDate ? (
            <p>
              Calculé avec votre poids du{' '}
              {format(new Date(levels.staleWeighInDate), 'd MMMM', { locale: fr })} ·{' '}
              <button type="button" className={LINK_CLASS} onClick={() => openProfile('weight')}>
                Mettre à jour
              </button>
            </p>
          ) : null}
          {references && levels.isAboveReferenceAge ? (
            <p>Repères établis sur des 18–39 ans</p>
          ) : null}
          <Link
            to="/help/athlete/$slug"
            params={{ slug: 'historique-records' }}
            className={LINK_CLASS}
          >
            Comment c’est calculé
          </Link>
        </div>

        <StrengthProfileDrawer
          open={profileOpen}
          onOpenChange={setProfileOpen}
          mode={profileMode}
        />
        {shareRequested ? (
          <Suspense fallback={null}>
            <StrengthShareDialog open={shareOpen} onOpenChange={setShareOpen} levels={levels} />
          </Suspense>
        ) : null}
      </>
    )
  }

  return (
    <Card data-testid="strength-level-card">
      <CardHeader>
        <CardTitle className="text-base font-bold">Niveau de force</CardTitle>
        <CardDescription>
          Selon votre poids et votre sexe, sur les 12 derniers mois.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {state.status === 'loading' ? (
          <div role="status" aria-label="Chargement du niveau de force">
            <Skeleton className={onlyLift ? 'h-28' : 'h-96'} />
          </div>
        ) : null}
        {state.status === 'error' ? (
          <div className="space-y-3">
            <FeedbackMessage variant="error">
              Impossible de charger votre niveau de force.
            </FeedbackMessage>
            <Button type="button" variant="soft" size="sm" onClick={state.retry}>
              Réessayer
            </Button>
          </div>
        ) : null}
        {state.status === 'ready' ? renderLevels(state.levels) : null}
      </CardContent>
    </Card>
  )
}
