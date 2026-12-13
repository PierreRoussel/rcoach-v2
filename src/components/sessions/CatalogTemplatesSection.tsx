import { useNavigate } from '@tanstack/react-router'
import { BookmarkPlus } from 'lucide-react'
import { useMemo, useState } from 'react'

import { TemplateLimitDialog } from '@/components/subscription/TemplateLimitDialog'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Pill } from '@/design-system'
import {
  useCatalogSessionTemplates,
  useImportCatalogSessionTemplate,
} from '@/hooks/useCatalogSessionTemplates'
import { useEntitlement } from '@/hooks/useSubscription'
import { useWorkoutTemplates } from '@/hooks/useWorkoutTemplates'
import { useMyWorkouts } from '@/hooks/useWorkouts'
import { CATALOG_LEVEL_LABELS, formatCatalogGoalTags } from '@/lib/catalog/session-template-labels'
import type { CatalogSessionLevel } from '@/lib/catalog/session-template-types'
import { waitForDialogClose } from '@/lib/router/dialog-navigation'
import { FREE_WORKOUT_TEMPLATES } from '@/lib/subscription/entitlements'
import {
  countActiveTemplates,
  countTemplateUsageFromWorkouts,
  rankTemplatesByUsage,
  resolveFrozenTemplateIds,
} from '@/lib/subscription/template-access'

type CatalogTemplatesSectionProps = {
  onImportSuccess?: (templateId: string) => void
}

export function CatalogTemplatesSection({ onImportSuccess }: CatalogTemplatesSectionProps) {
  const navigate = useNavigate()
  const { data: catalog = [], isLoading, error } = useCatalogSessionTemplates()
  const importCatalog = useImportCatalogSessionTemplate()
  const { data: templates } = useWorkoutTemplates()
  const { data: workouts = [] } = useMyWorkouts()
  const { entitled: hasUnlimitedTemplates, isPremium } = useEntitlement('unlimited_templates')
  const [limitDialogOpen, setLimitDialogOpen] = useState(false)
  const [importingSlug, setImportingSlug] = useState<string | null>(null)
  const [importError, setImportError] = useState<string | null>(null)

  const frozenTemplateIds = useMemo(() => {
    if (!templates) {
      return new Set<string>()
    }
    const usage = countTemplateUsageFromWorkouts(workouts)
    const ranked = rankTemplatesByUsage(templates, usage)
    return resolveFrozenTemplateIds(ranked, isPremium)
  }, [isPremium, templates, workouts])

  const activeTemplateCount = templates
    ? countActiveTemplates(templates, frozenTemplateIds)
    : 0
  const atTemplateLimit =
    !hasUnlimitedTemplates && activeTemplateCount >= FREE_WORKOUT_TEMPLATES

  async function handleImport(slug: string) {
    if (atTemplateLimit) {
      setLimitDialogOpen(true)
      return
    }

    setImportError(null)
    setImportingSlug(slug)

    try {
      const created = await importCatalog.mutateAsync(slug)
      onImportSuccess?.(created.id)
      await waitForDialogClose()
      await navigate({
        to: '/app/sessions/$templateId',
        params: { templateId: created.id },
        viewTransition: false,
      })
    } catch (importFailure) {
      setImportError(
        importFailure instanceof Error
          ? importFailure.message
          : "Impossible d'ajouter le modèle.",
      )
    } finally {
      setImportingSlug(null)
    }
  }

  if (!isLoading && catalog.length === 0 && !error) {
    return null
  }

  return (
    <Card className="gap-0 overflow-hidden p-0">
      <div className="p-5">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-accent">
          Découvrir
        </p>
        <h2 className="mt-1 text-base font-bold">Modèles RCoach</h2>
        <p className="text-sm text-text2">Séances officielles à ajouter en un tap.</p>
        {importError ? <p className="mt-2 text-sm text-destructive">{importError}</p> : null}
      </div>
      <div className="space-y-3 px-5 pb-5">
        {isLoading ? <p className="text-sm text-text2">Chargement...</p> : null}
        {error ? (
          <p className="text-sm text-destructive">
            {error instanceof Error ? error.message : 'Erreur de chargement'}
          </p>
        ) : null}
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {catalog.map((entry) => {
            const levelKey = entry.level as CatalogSessionLevel
            const levelLabel = CATALOG_LEVEL_LABELS[levelKey] ?? entry.level
            const meta = [
              levelLabel,
              entry.durationMinutes ? `${entry.durationMinutes} min` : null,
              entry.muscleSummary,
            ]
              .filter(Boolean)
              .join(' · ')

            return (
              <li key={entry.slug} className="rounded-[12px] bg-surface2 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-base font-bold">{entry.title}</p>
                    <p className="mt-1 text-sm text-text2">{meta}</p>
                    {entry.goalTags.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Pill tone="default">
                          {formatCatalogGoalTags(entry.goalTags)}
                        </Pill>
                      </div>
                    ) : null}
                  </div>
                  <Button
                    type="button"
                    variant="soft"
                    size="sm"
                    className="shrink-0"
                    disabled={importCatalog.isPending}
                    onClick={() => void handleImport(entry.slug)}
                  >
                    <BookmarkPlus className="size-4" />
                    {importingSlug === entry.slug ? 'Ajout...' : 'Ajouter'}
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      </div>
      <TemplateLimitDialog open={limitDialogOpen} onOpenChange={setLimitDialogOpen} />
    </Card>
  )
}