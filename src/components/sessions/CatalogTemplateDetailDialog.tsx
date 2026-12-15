import { BookmarkPlus } from 'lucide-react'
import { useMemo } from 'react'

import { Button } from '@/components/ui/button'
import { FullPageDialog } from '@/components/ui/full-page-dialog'
import { DisplayExerciseName } from '@/components/workout/DisplayExerciseName'
import { Pill } from '@/design-system'
import { useCatalogSessionTemplateDetail } from '@/hooks/useCatalogSessionTemplates'
import {
  buildCatalogTemplateDetailFromManifest,
  buildCatalogTemplateDetailModel,
} from '@/lib/catalog/catalog-template-detail'
import { getManifestCatalogSessionTemplate } from '@/lib/catalog/session-templates-manifest'
import type { CatalogSessionTemplateView } from '@/lib/catalog/session-templates'
import { formatCatalogEntryMeta } from '@/lib/catalog/session-template-labels'

type CatalogTemplateDetailDialogProps = {
  /** Entrée de la liste (affichée tout de suite, avant le chargement du détail). */
  entry: CatalogSessionTemplateView | null
  onOpenChange: (open: boolean) => void
  onImport: (entry: CatalogSessionTemplateView) => void
  isImporting: boolean
  importError: string | null
}

/** Détail plein écran d'un modèle du catalogue : constitution de la séance avant ajout. */
export function CatalogTemplateDetailDialog({
  entry,
  onOpenChange,
  onImport,
  isImporting,
  importError,
}: CatalogTemplateDetailDialogProps) {
  const slug = entry?.slug ?? null
  const { data: detail, isLoading, error } = useCatalogSessionTemplateDetail(slug)
  const model = useMemo(() => {
    if (detail?.source_workout_template) {
      return buildCatalogTemplateDetailModel(detail)
    }
    if (isLoading || !slug) {
      return null
    }
    const manifest = getManifestCatalogSessionTemplate(slug)
    return manifest ? buildCatalogTemplateDetailFromManifest(manifest) : null
  }, [detail, isLoading, slug])

  const title = model?.title ?? entry?.title ?? 'Modèle'
  const description = model?.description || entry?.description || undefined
  const meta = model?.meta ?? (entry ? formatCatalogEntryMeta(entry) : '')

  return (
    <FullPageDialog
      open={entry != null}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      closeLabel="Retour au catalogue"
      footer={
        entry ? (
          <Button
            type="button"
            variant="pill"
            disabled={isImporting}
            onClick={() => onImport(entry)}
          >
            <BookmarkPlus className="size-5" />
            {isImporting ? 'Ajout...' : 'Ajouter à mes modèles'}
          </Button>
        ) : null
      }
    >
      <div className="space-y-4" data-testid="catalog-template-detail">
        {meta ? <p className="text-[13px] text-text2 tabular-nums">{meta}</p> : null}

        {model?.source === 'remote' ? (
          <div className="flex flex-wrap gap-2">
            <Pill tone="primary">{model.sessionModeLabel}</Pill>
            {model.defaultRestLabel ? (
              <Pill tone="default">Repos {model.defaultRestLabel}</Pill>
            ) : null}
            {model.goalLabel ? <Pill tone="default">{model.goalLabel}</Pill> : null}
          </div>
        ) : null}

        {importError ? (
          <p role="alert" className="text-sm text-destructive">
            {importError}
          </p>
        ) : null}

        {isLoading ? <p className="text-sm text-text2">Chargement...</p> : null}
        {error ? (
          <p className="text-sm text-destructive">
            {error instanceof Error ? error.message : 'Erreur de chargement'}
          </p>
        ) : null}
        {!isLoading && !error && (!model || model.source === 'manifest') ? (
          <p className="text-sm text-text2">
            Séries, charges et repos seront détaillés dès l&apos;activation du catalogue.
          </p>
        ) : null}

        {model ? (
          <section aria-labelledby="catalog-detail-exercises" className="rounded-[20px] bg-surface p-5">
            <h2
              id="catalog-detail-exercises"
              className="m-0 text-xs font-semibold tracking-[0.12em] text-brand-accent uppercase"
            >
              Exercices ({model.exercises.length})
            </h2>
            {model.exercises.length === 0 ? (
              <p className="mt-3 text-sm text-text2">Aucun exercice dans ce modèle.</p>
            ) : (
              <ol className="m-0 mt-3 flex list-none flex-col gap-2 p-0">
                {model.exercises.map((exercise, index) => (
                  <li key={exercise.key} className="rounded-[12px] bg-surface2 p-4">
                    <p className="m-0 text-base font-bold leading-tight">
                      <span className="mr-2 text-text3 tabular-nums">{index + 1}.</span>
                      {exercise.groupLabel ? (
                        <span className="text-brand-accent">{exercise.groupLabel} · </span>
                      ) : null}
                      <DisplayExerciseName
                        name={exercise.name}
                        nameFr={exercise.nameFr}
                        exerciseId={exercise.exerciseId}
                      />
                    </p>
                    <p className="m-0 mt-1 text-[13px] text-text2 tabular-nums">
                      {[exercise.muscleLabel, exercise.equipmentLabel, exercise.setsSummary]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    {exercise.restLabel ? (
                      <p className="m-0 mt-1 text-[13px] text-text2 tabular-nums">
                        Repos {exercise.restLabel}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ol>
            )}
          </section>
        ) : null}
      </div>
    </FullPageDialog>
  )
}
