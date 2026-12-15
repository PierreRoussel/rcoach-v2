import { useNavigate } from '@tanstack/react-router'
import { BookmarkPlus, ChevronRight, LibraryBig } from 'lucide-react'
import { useMemo, useState } from 'react'

import { CatalogTemplateDetailDialog } from '@/components/sessions/CatalogTemplateDetailDialog'
import { TemplateLimitDialog } from '@/components/subscription/TemplateLimitDialog'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { FullPageDialog } from '@/components/ui/full-page-dialog'
import { Pill } from '@/design-system'
import {
  useCatalogSessionTemplates,
  useImportCatalogSessionTemplate,
} from '@/hooks/useCatalogSessionTemplates'
import { useEntitlement } from '@/hooks/useSubscription'
import { useWorkoutTemplates } from '@/hooks/useWorkoutTemplates'
import { useMyWorkouts } from '@/hooks/useWorkouts'
import {
  CATALOG_NOT_DEPLOYED_MESSAGE,
  CatalogImportError,
} from '@/lib/catalog/catalog-import-errors'
import type { CatalogSessionTemplateView } from '@/lib/catalog/session-templates'
import {
  formatCatalogEntryMeta,
  formatCatalogGoalTags,
  formatCatalogTemplateCount,
} from '@/lib/catalog/session-template-labels'
import { waitForDialogClose } from '@/lib/router/dialog-navigation'
import { FREE_WORKOUT_TEMPLATES } from '@/lib/subscription/entitlements'
import {
  countActiveTemplates,
  countTemplateUsageFromWorkouts,
  rankTemplatesByUsage,
  resolveFrozenTemplateIds,
} from '@/lib/subscription/template-access'

const CATALOG_DESCRIPTION = 'Séances officielles RCoach à ajouter en un tap.'

/** Tuile « Catalogue » (page Séances) : ouvre le catalogue de modèles en plein écran. */
export function CatalogTemplatesTile() {
  const [open, setOpen] = useState(false)
  const { data: catalog = [], isLoading, error } = useCatalogSessionTemplates()

  if (!isLoading && catalog.length === 0 && !error) {
    return null
  }

  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-base font-bold">Catalogue</h2>
          <p className="text-sm text-text2">
            {catalog.length > 0 ? formatCatalogTemplateCount(catalog.length) : CATALOG_DESCRIPTION}
          </p>
        </div>
        <Button
          variant="soft"
          size="sm"
          className="shrink-0"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
        >
          <LibraryBig className="size-4" />
          Ouvrir
        </Button>
      </div>
      <FullPageDialog
        open={open}
        onOpenChange={setOpen}
        title="Catalogue"
        description={CATALOG_DESCRIPTION}
      >
        <CatalogTemplatesBrowser onBeforeNavigate={() => setOpen(false)} />
      </FullPageDialog>
    </Card>
  )
}

function CatalogTemplatesBrowser({ onBeforeNavigate }: { onBeforeNavigate: () => void }) {
  const navigate = useNavigate()
  const { data: catalog = [], isLoading, error } = useCatalogSessionTemplates()
  const importCatalog = useImportCatalogSessionTemplate()
  const { data: templates } = useWorkoutTemplates()
  const { data: workouts = [] } = useMyWorkouts()
  const { entitled: hasUnlimitedTemplates, isPremium } = useEntitlement('unlimited_templates')
  const [limitDialogOpen, setLimitDialogOpen] = useState(false)
  const [importingSlug, setImportingSlug] = useState<string | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const [selectedEntry, setSelectedEntry] = useState<CatalogSessionTemplateView | null>(null)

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

  async function handleImport(entry: CatalogSessionTemplateView) {
    const { slug } = entry
    if (atTemplateLimit) {
      setLimitDialogOpen(true)
      return
    }

    // Liste issue du manifeste local : rien à copier côté serveur.
    if (entry.source === 'manifest') {
      setImportError(CATALOG_NOT_DEPLOYED_MESSAGE)
      return
    }

    setImportError(null)
    setImportingSlug(slug)

    try {
      const created = await importCatalog.mutateAsync(slug)
      setSelectedEntry(null)
      onBeforeNavigate()
      await waitForDialogClose()
      await navigate({
        to: '/app/sessions/$templateId',
        params: { templateId: created.id },
        viewTransition: false,
      })
    } catch (importFailure) {
      if (importFailure instanceof CatalogImportError && importFailure.capReached) {
        setLimitDialogOpen(true)
      }
      setImportError(
        importFailure instanceof Error
          ? importFailure.message
          : "Impossible d'ajouter le modèle.",
      )
    } finally {
      setImportingSlug(null)
    }
  }

  return (
    <div className="space-y-3">
      {importError && !selectedEntry ? (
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
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {catalog.map((entry) => (
          <li key={entry.slug} className="rounded-[12px] bg-surface2 p-4">
            <div className="flex items-start justify-between gap-3">
              <button
                type="button"
                className="min-w-0 flex-1 rounded-[12px] text-left outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus"
                aria-label={`Voir le détail : ${entry.title}`}
                onClick={() => {
                  setImportError(null)
                  setSelectedEntry(entry)
                }}
              >
                <span className="flex items-center gap-1 text-base font-bold">
                  {entry.title}
                  <ChevronRight className="size-4 shrink-0 text-text3" aria-hidden />
                </span>
                <span className="mt-1 block text-sm text-text2">{formatCatalogEntryMeta(entry)}</span>
                {entry.goalTags.length > 0 ? (
                  <span className="mt-2 flex flex-wrap gap-2">
                    <Pill tone="default">{formatCatalogGoalTags(entry.goalTags)}</Pill>
                  </span>
                ) : null}
              </button>
              <Button
                type="button"
                variant="soft"
                size="sm"
                className="shrink-0"
                disabled={importCatalog.isPending}
                onClick={() => void handleImport(entry)}
              >
                <BookmarkPlus className="size-4" />
                {importingSlug === entry.slug ? 'Ajout...' : 'Ajouter'}
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <CatalogTemplateDetailDialog
        entry={selectedEntry}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedEntry(null)
          }
        }}
        onImport={(entry) => void handleImport(entry)}
        isImporting={importingSlug != null && importingSlug === selectedEntry?.slug}
        importError={selectedEntry ? importError : null}
      />
      <TemplateLimitDialog open={limitDialogOpen} onOpenChange={setLimitDialogOpen} />
    </div>
  )
}
