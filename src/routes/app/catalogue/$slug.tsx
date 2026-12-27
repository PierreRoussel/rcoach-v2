import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft, BookmarkPlus, Lock, Play } from 'lucide-react'
import { useMemo, useState } from 'react'

import { ListSkeleton } from '@/design-system'
import { CatalogCover } from '@/components/catalog/CatalogCover'
import { CatalogFavoriteButton } from '@/components/catalog/CatalogFavoriteButton'
import { CatalogPremiumBadge } from '@/components/catalog/CatalogTemplateCard'
import { useCatalogTemplateActions } from '@/components/catalog/useCatalogTemplateActions'
import { TemplateLimitDialog } from '@/components/subscription/TemplateLimitDialog'
import { Button } from '@/components/ui/button'
import { DisplayExerciseName } from '@/components/workout/DisplayExerciseName'
import { WorkoutSessionConflictDialog } from '@/components/workout/WorkoutSessionConflictDialog'
import { useCatalogBrowse } from '@/hooks/useCatalogBrowse'
import { useCatalogSessionTemplateDetail } from '@/hooks/useCatalogSessionTemplates'
import { CATALOG_EQUIPMENT_LABELS, muscleShares } from '@/lib/catalog/catalog-browse'
import { buildCatalogTemplateDetailModel } from '@/lib/catalog/catalog-template-detail'
import { withoutWarmUpLines } from '@/lib/catalog/session-template-muscle-summary'
import { CATALOG_LEVEL_LABELS } from '@/lib/catalog/session-template-labels'
import type { CatalogSessionLevel } from '@/lib/catalog/session-template-types'
import { MUSCLE_GROUP_LABELS, normalizeMuscleGroup } from '@/lib/stats/muscle-groups'
import { describeActionError } from '@/lib/ui/query-error'

export const Route = createFileRoute('/app/catalogue/$slug')({
  component: CatalogTemplatePage,
})

function CatalogTemplatePage() {
  const { slug } = Route.useParams()
  const { data: browse } = useCatalogBrowse()
  const { data: detail, isLoading, error } = useCatalogSessionTemplateDetail(slug)
  const actions = useCatalogTemplateActions()
  const [conflictOpen, setConflictOpen] = useState(false)

  const entry = browse?.templates.find((item) => item.slug === slug)
  const category = browse?.categories.find((item) => item.slug === entry?.categorySlug)
  const model = useMemo(() => (detail?.source_workout_template ? buildCatalogTemplateDetailModel(detail) : null), [detail])
  const shares = useMemo(
    () =>
      muscleShares(
        withoutWarmUpLines(detail?.source_workout_template?.workout_template_exercises ?? []).map((line) => line.exercise?.muscle_group),
        (group) => MUSCLE_GROUP_LABELS[normalizeMuscleGroup(group)],
      ),
    [detail],
  )

  const title = model?.title ?? entry?.title ?? 'Séance'
  const source = detail?.source_workout_template
  const level = entry ? (CATALOG_LEVEL_LABELS[entry.level as CatalogSessionLevel] ?? entry.level) : null
  const pills = [category?.title_fr, ...(entry?.equipment ?? []).map((v) => CATALOG_EQUIPMENT_LABELS[v] ?? v)].filter(Boolean)

  const art = entry
    ? { exercises: entry.coverExercises, categorySlug: entry.categorySlug, className: 'catalog-cover-art--hero' }
    : undefined

  const premiumLocked = Boolean(entry?.isPremium) && !actions.isPremium

  function start() {
    if (!source) return
    if (actions.hasActiveWorkout) {
      setConflictOpen(true)
      return
    }
    void actions.startNow(title, source)
  }

  return (
    <div className="-mx-5 -mt-5 -mb-[100px] pb-28 md:mx-0 md:mt-0" data-testid="catalog-template-page">
      <CatalogCover fileId={entry?.coverFileId} color={category?.color} width={1600} scrim photo={entry ? { categorySlug: entry.categorySlug, equipment: entry.equipment } : undefined} art={art} className="h-[330px] md:rounded-[20px]">
        <div className="flex h-full flex-col justify-between p-4 pb-12 text-white md:p-6 md:pb-12">
          <div className="flex justify-between">
            <Link
              to="/app/catalogue"
              search={{}}
              aria-label="Retour au catalogue"
              className="grid size-10 place-items-center rounded-[12px] bg-black/35 backdrop-blur-sm"
            >
              <ArrowLeft className="size-5" />
            </Link>
            {entry ? <CatalogFavoriteButton slug={entry.slug} title={title} /> : null}
          </div>
          <div>
            {entry?.isPremium ? <CatalogPremiumBadge className="mr-1.5 align-middle" /> : null}
            {pills.length > 0 ? (
              <span className="inline-block rounded-[8px] bg-white/20 px-2 py-1 text-xs font-bold">{pills.join(' · ')}</span>
            ) : null}
            <h1 className="m-0 mt-2 text-[30px] leading-[1.05] font-extrabold md:text-4xl">{title}</h1>
            {entry?.tagline || model?.description ? (
              <p className="m-0 mt-1.5 line-clamp-3 text-sm opacity-90">{entry?.tagline || model?.description}</p>
            ) : null}
          </div>
        </div>
      </CatalogCover>

      <div className="relative -mt-7 space-y-4 px-5 md:px-0">
        <dl className="m-0 grid grid-cols-3 gap-2">
          {[
            { label: 'Durée', value: entry?.durationMinutes ? `${entry.durationMinutes} min` : '—' },
            { label: 'Niveau', value: (level === 'Intermédiaire' ? 'Inter.' : level) ?? '—' },
            {
              label: 'Exercices',
              value: premiumLocked ? '—' : String(model?.exercises.length ?? entry?.exerciseCount ?? '—'),
            },
          ].map((stat) => (
            <div key={stat.label} className="rounded-[14px] bg-surface p-2.5 text-center shadow-[0_4px_14px_rgb(0_0_0/0.08)]">
              <dd className="m-0 truncate text-[17px] font-bold">{stat.value}</dd>
              <dt className="text-[11px] text-text2">{stat.label}</dt>
            </div>
          ))}
        </dl>

        {entry?.tagline && model?.description ? <p className="pt-1 text-sm leading-relaxed text-text2">{model.description}</p> : null}
        {actions.error ? (
          <p role="alert" className="text-sm text-destructive">
            {actions.error}
          </p>
        ) : null}
        {isLoading ? <ListSkeleton rows={3} label="Chargement de la séance" /> : null}
        {error ? <p className="text-sm text-destructive">{describeActionError(error, 'Erreur')}</p> : null}
        {premiumLocked ? (
          <section data-testid="catalog-premium-lock" className="!mt-6 flex items-start gap-4 rounded-[16px] bg-surface p-5">
            <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-foreground text-background">
              <Lock className="size-5" aria-hidden />
            </span>
            <div>
              <h2 className="m-0 text-base leading-snug font-bold">Séance réservée aux membres Premium</h2>
              <p className="m-0 mt-2 text-sm leading-relaxed text-text2">
                Passez Premium pour découvrir le déroulé, lancer cette séance et l’ajouter à vos modèles.
              </p>
            </div>
          </section>
        ) : null}
        {!isLoading && !detail && !premiumLocked ? <p className="text-sm text-text2">Cette séance n’est plus disponible.</p> : null}

        {shares.length > 0 ? (
          <section aria-labelledby="catalog-muscles" className="rounded-[14px] bg-surface p-3.5">
            <h2 id="catalog-muscles" className="m-0 text-[13px] font-bold">
              Muscles sollicités
            </h2>
            <ul className="m-0 mt-2 list-none space-y-2 p-0">
              {shares.map((share) => (
                <li key={share.label}>
                  <div className="flex justify-between text-xs">
                    <span>{share.label}</span>
                    <span className="text-text3 tabular-nums">{share.percent} %</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface2">
                    <div className="h-full rounded-full bg-sage" style={{ width: `${share.percent}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {model ? (
          <section aria-labelledby="catalog-steps">
            <div className="mb-2 flex items-baseline justify-between">
              <h2 id="catalog-steps" className="m-0 text-lg font-extrabold">
                Déroulé ({model.exercises.length})
              </h2>
              <span className="text-xs font-semibold text-brand-accent">
                {[model.sessionModeLabel, model.defaultRestLabel ? `Repos ${model.defaultRestLabel}` : null]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </div>
            <ol className="m-0 flex list-none flex-col gap-2 p-0">
              {model.exercises.map((exercise, index) => (
                <li key={exercise.key} className="flex items-start gap-3 rounded-[14px] bg-surface p-2.5">
                  <CatalogCover fileId={null} color={category?.color} className="grid size-11 shrink-0 place-items-center rounded-[10px]">
                    <span className="grid size-11 place-items-center font-extrabold text-white">{index + 1}</span>
                  </CatalogCover>
                  <div className="min-w-0">
                    <p className="m-0 text-sm leading-tight font-bold">
                      {exercise.groupLabel ? <span className="text-brand-accent">{exercise.groupLabel} · </span> : null}
                      <DisplayExerciseName name={exercise.name} nameFr={exercise.nameFr} exerciseId={exercise.exerciseId} />
                    </p>
                    <p className="m-0 mt-0.5 text-xs text-text2 tabular-nums">
                      {[exercise.equipmentLabel, exercise.setsSummary, exercise.restLabel ? `repos ${exercise.restLabel}` : null].filter(Boolean).join(' · ')}
                    </p>
                    {exercise.notes ? (
                      <p className="m-0 mt-1 text-xs leading-snug text-text3" data-testid="catalog-exercise-note">
                        {exercise.notes}
                      </p>
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        ) : null}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 mx-auto flex max-w-lg gap-2.5 bg-gradient-to-t from-bg via-bg/95 to-transparent px-5 pt-6 pb-[calc(16px+env(safe-area-inset-bottom))]">
        {premiumLocked ? (
          <Button asChild variant="pill" className="flex-1 rounded-[14px]">
            <Link to="/app/premium" data-testid="catalog-premium-cta">
              <Lock className="size-5" />
              Débloquer avec Premium
            </Link>
          </Button>
        ) : (
          <>
            <Button
              type="button"
              variant="outline"
              className="min-h-14 rounded-[14px] bg-surface px-4 font-bold"
              disabled={!detail || actions.isAdding}
              onClick={() =>
                void actions.addToMyTemplates({ slug, source: entry?.source ?? 'remote', isPremium: entry?.isPremium ?? false })
              }
            >
              <BookmarkPlus className="size-5" />
              {actions.isAdding ? 'Ajout…' : 'Ajouter'}
            </Button>
            <Button type="button" variant="pill" className="flex-1 rounded-[14px]" disabled={!source} onClick={start}>
              <Play className="size-5" />
              Lancer la séance
            </Button>
          </>
        )}
      </div>

      <TemplateLimitDialog open={actions.limitDialogOpen} onOpenChange={actions.setLimitDialogOpen} />
      <WorkoutSessionConflictDialog
        open={conflictOpen}
        onOpenChange={setConflictOpen}
        currentSessionTitle={actions.currentSessionTitle}
        nextSessionLabel={title}
        onResume={() => setConflictOpen(false)}
        onAbandonAndStart={() => {
          setConflictOpen(false)
          if (source) void actions.startNow(title, source, { abandonCurrent: true })
        }}
        isPending={false}
      />
    </div>
  )
}
