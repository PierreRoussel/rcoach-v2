import { Link } from '@tanstack/react-router'
import { Eye, EyeOff, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState, type Dispatch, type SetStateAction } from 'react'

import { AdminDataTable, type AdminTableColumn } from '@/components/admin/AdminDataTable'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Pill } from '@/design-system'
import {
  useAdminCatalogTemplates,
  useDeleteCatalogTemplate,
  useSaveCatalogTemplate,
} from '@/hooks/useAdminCatalogTemplates'
import { useWorkoutTemplates } from '@/hooks/useWorkoutTemplates'
import {
  CATALOG_GOAL_OPTIONS,
  CATALOG_LEVEL_OPTIONS,
  adminCatalogFormFromEntry,
  emptyAdminCatalogForm,
  nextCatalogSortOrder,
  toggleCatalogGoalTag,
  validateAdminCatalogForm,
  withCatalogTitle,
  type AdminCatalogFormState,
} from '@/lib/catalog/admin-catalog-form'
import { formatCatalogEntryMeta, formatCatalogGoalTags } from '@/lib/catalog/session-template-labels'
import { summarizeTemplateMuscleGroups } from '@/lib/catalog/session-template-muscle-summary'
import type { CatalogSessionLevel } from '@/lib/catalog/session-template-types'
import type { AdminCatalogSessionTemplate } from '@/lib/graphql/operations'

const KEEP_CONTENT = '__keep__'

/** Onglet admin : modèles officiels du catalogue (copiés depuis vos modèles, visibles par tous). */
export function AdminCatalogTab() {
  const { data: entries = [], isLoading, error } = useAdminCatalogTemplates()
  const saveEntry = useSaveCatalogTemplate()
  const deleteEntry = useDeleteCatalogTemplate()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState<AdminCatalogFormState>(() => emptyAdminCatalogForm(10))
  const [message, setMessage] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  function openCreateDialog() {
    setForm(emptyAdminCatalogForm(nextCatalogSortOrder(entries)))
    setActionError(null)
    setDialogOpen(true)
  }

  function openEditDialog(entry: AdminCatalogSessionTemplate) {
    setForm(adminCatalogFormFromEntry(entry))
    setActionError(null)
    setDialogOpen(true)
  }

  async function handleSubmit() {
    setMessage(null)
    const result = validateAdminCatalogForm(
      form,
      entries.map((entry) => entry.slug),
    )
    if (!result.ok) {
      setActionError(result.error)
      return
    }

    setActionError(null)
    try {
      const saved = await saveEntry.mutateAsync(result.variables)
      setMessage(
        saved.is_published
          ? `« ${saved.title_fr} » est publié dans le catalogue.`
          : `« ${saved.title_fr} » est enregistré (non publié).`,
      )
      setDialogOpen(false)
    } catch (saveError) {
      setActionError(saveError instanceof Error ? saveError.message : 'Enregistrement impossible.')
    }
  }

  async function handleTogglePublished(entry: AdminCatalogSessionTemplate) {
    setMessage(null)
    setActionError(null)
    const result = validateAdminCatalogForm(
      { ...adminCatalogFormFromEntry(entry), isPublished: !entry.is_published },
      [],
    )
    if (!result.ok) {
      setActionError(result.error)
      return
    }

    try {
      const saved = await saveEntry.mutateAsync(result.variables)
      setMessage(
        saved.is_published ? `« ${saved.title_fr} » publié.` : `« ${saved.title_fr} » dépublié.`,
      )
    } catch (toggleError) {
      setActionError(toggleError instanceof Error ? toggleError.message : 'Action impossible.')
    }
  }

  async function handleDelete(entry: AdminCatalogSessionTemplate) {
    if (
      !window.confirm(
        `Supprimer « ${entry.title_fr} » du catalogue ? Les copies déjà ajoutées par les utilisateurs restent dans leurs modèles.`,
      )
    ) {
      return
    }

    setMessage(null)
    setActionError(null)
    try {
      await deleteEntry.mutateAsync(entry.slug)
      setMessage(`« ${entry.title_fr} » supprimé du catalogue.`)
    } catch (deleteError) {
      setActionError(deleteError instanceof Error ? deleteError.message : 'Suppression impossible.')
    }
  }

  const busy = saveEntry.isPending || deleteEntry.isPending

  const columns: Array<AdminTableColumn<AdminCatalogSessionTemplate>> = [
      {
        id: 'entry',
        header: 'Modèle',
        cell: (row) => (
          <div>
            <p className="font-display font-bold">{row.title_fr}</p>
            <p className="font-data text-xs text-muted-foreground">{row.slug}</p>
          </div>
        ),
      },
      {
        id: 'content',
        header: 'Contenu',
        cell: (row) => {
          const lines = row.source_workout_template?.workout_template_exercises ?? []
          return (
            <span className="text-muted-foreground">
              {formatCatalogEntryMeta({
                level: row.level,
                durationMinutes: row.duration_minutes,
                muscleSummary: summarizeTemplateMuscleGroups(lines),
              })}
              {` · ${lines.length} exercice${lines.length > 1 ? 's' : ''}`}
            </span>
          )
        },
      },
      {
        id: 'status',
        header: 'Statut',
        cell: (row) => (
          <div className="flex flex-wrap gap-1">
            {row.is_published ? (
              <Pill tone="solid-primary">Publié</Pill>
            ) : (
              <Pill tone="default">Brouillon</Pill>
            )}
            {row.goal_tags.length > 0 ? (
              <Pill tone="secondary">{formatCatalogGoalTags(row.goal_tags)}</Pill>
            ) : null}
          </div>
        ),
      },
      {
        id: 'actions',
        header: '',
        className: 'w-36',
        cell: (row) => (
          <div className="flex justify-end gap-1">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={`${row.is_published ? 'Dépublier' : 'Publier'} ${row.title_fr}`}
              disabled={busy}
              onClick={() => void handleTogglePublished(row)}
            >
              {row.is_published ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={`Modifier ${row.title_fr}`}
              onClick={() => openEditDialog(row)}
            >
              <Pencil className="size-4" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={`Supprimer ${row.title_fr}`}
              disabled={busy}
              onClick={() => void handleDelete(row)}
            >
              <Trash2 className="size-4 text-destructive" />
            </Button>
          </div>
        ),
      },
  ]

  return (
    <div className="space-y-4">
      <Card className="rounded-2xl border-border">
        <CardHeader className="flex flex-row items-start justify-between gap-3">
          <div>
            <CardTitle className="font-display font-black">Catalogue de séances</CardTitle>
            <CardDescription>
              Composez la séance dans{' '}
              <Link to="/app/sessions/new" className="font-semibold text-brand-accent">
                l&apos;éditeur de modèles
              </Link>
              , puis publiez-la ici : une copie officielle est proposée à tous les utilisateurs.
            </CardDescription>
          </div>
          <Button type="button" variant="pill" size="sm" onClick={openCreateDialog}>
            <Plus className="size-4" />
            Nouveau modèle
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {message ? <FeedbackMessage variant="success">{message}</FeedbackMessage> : null}
          {actionError && !dialogOpen ? (
            <FeedbackMessage variant="error">{actionError}</FeedbackMessage>
          ) : null}
          {error ? (
            <FeedbackMessage variant="error">
              {error instanceof Error ? error.message : 'Impossible de charger le catalogue.'}
            </FeedbackMessage>
          ) : null}
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Chargement du catalogue...</p>
          ) : (
            <AdminDataTable
              columns={columns}
              rows={entries}
              getRowKey={(row) => row.id}
              emptyMessage="Aucun modèle dans le catalogue."
            />
          )}
        </CardContent>
      </Card>

      <CatalogEntryDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        form={form}
        setForm={setForm}
        actionError={actionError}
        isPending={saveEntry.isPending}
        onSubmit={() => void handleSubmit()}
      />
    </div>
  )
}

function CatalogEntryDialog({
  open,
  onOpenChange,
  form,
  setForm,
  actionError,
  isPending,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  form: AdminCatalogFormState
  setForm: Dispatch<SetStateAction<AdminCatalogFormState>>
  actionError: string | null
  isPending: boolean
  onSubmit: () => void
}) {
  const { data: myTemplates = [], isLoading: templatesLoading } = useWorkoutTemplates()

  function chooseSource(value: string) {
    const sourceTemplateId = value === KEEP_CONTENT ? null : value
    setForm((current) => {
      const next = { ...current, sourceTemplateId }
      const template = myTemplates.find((entry) => entry.id === sourceTemplateId)
      return template && !current.title.trim() ? withCatalogTitle(next, template.name) : next
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display font-black">
            {form.isNew ? 'Nouveau modèle du catalogue' : 'Modifier le modèle du catalogue'}
          </DialogTitle>
          <DialogDescription>
            Le contenu (exercices, séries, repos) est copié depuis l&apos;un de vos modèles au
            moment de l&apos;enregistrement. Seuls les exercices du catalogue public sont acceptés.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="catalog-source">
              {form.isNew ? 'Modèle à publier' : 'Contenu de la séance'}
            </Label>
            <Select
              value={form.sourceTemplateId ?? (form.isNew ? '' : KEEP_CONTENT)}
              onValueChange={chooseSource}
            >
              <SelectTrigger id="catalog-source">
                <SelectValue
                  placeholder={templatesLoading ? 'Chargement...' : 'Choisir un de mes modèles'}
                />
              </SelectTrigger>
              <SelectContent>
                {!form.isNew ? (
                  <SelectItem value={KEEP_CONTENT}>Conserver le contenu actuel</SelectItem>
                ) : null}
                {myTemplates.map((template) => (
                  <SelectItem key={template.id} value={template.id}>
                    {form.isNew ? template.name : `Remplacer par : ${template.name}`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {!templatesLoading && myTemplates.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Aucun modèle perso : créez d&apos;abord la séance dans l&apos;éditeur de modèles.
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="catalog-title">Titre affiché</Label>
            <Input
              id="catalog-title"
              value={form.title}
              placeholder="Full body débutant — 30 min"
              onChange={(event) => {
                const title = event.target.value
                setForm((current) => withCatalogTitle(current, title))
              }}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="catalog-slug">Slug (URL publique)</Label>
            <Input
              id="catalog-slug"
              value={form.slug}
              disabled={!form.isNew}
              placeholder="full-body-debutant-30"
              onChange={(event) => {
                const slug = event.target.value
                setForm((current) => ({ ...current, slug, slugEdited: true }))
              }}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="catalog-description">Description</Label>
            <Textarea
              id="catalog-description"
              value={form.description}
              rows={3}
              onChange={(event) => {
                const description = event.target.value
                setForm((current) => ({ ...current, description }))
              }}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="catalog-level">Niveau</Label>
              <Select
                value={form.level}
                onValueChange={(value) =>
                  setForm((current) => ({ ...current, level: value as CatalogSessionLevel }))
                }
              >
                <SelectTrigger id="catalog-level">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATALOG_LEVEL_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="catalog-duration">Durée (min)</Label>
              <Input
                id="catalog-duration"
                type="number"
                inputMode="numeric"
                min={1}
                max={300}
                value={form.durationMinutes}
                onChange={(event) => {
                  const durationMinutes = event.target.value
                  setForm((current) => ({ ...current, durationMinutes }))
                }}
              />
            </div>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Objectifs</legend>
            <div className="flex flex-wrap gap-2">
              {CATALOG_GOAL_OPTIONS.map((option) => {
                const selected = form.goalTags.includes(option.value)
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={selected}
                    className="rounded-full"
                    onClick={() =>
                      setForm((current) => ({
                        ...current,
                        goalTags: toggleCatalogGoalTag(current.goalTags, option.value),
                      }))
                    }
                  >
                    <Pill tone={selected ? 'solid-primary' : 'default'}>{option.label}</Pill>
                  </button>
                )
              })}
            </div>
          </fieldset>

          <div className="space-y-2">
            <Label htmlFor="catalog-sort">Ordre d&apos;affichage</Label>
            <Input
              id="catalog-sort"
              type="number"
              inputMode="numeric"
              value={form.sortOrder}
              onChange={(event) => {
                const sortOrder = event.target.value
                setForm((current) => ({ ...current, sortOrder }))
              }}
            />
          </div>

          <div className="flex items-center justify-between rounded-xl border border-border px-3 py-2">
            <div>
              <Label htmlFor="catalog-published" className="text-sm font-medium">
                Publié
              </Label>
              <p className="text-xs text-muted-foreground">
                Visible et ajoutable par tous les utilisateurs (app et pages publiques).
              </p>
            </div>
            <Switch
              id="catalog-published"
              checked={form.isPublished}
              onCheckedChange={(checked) =>
                setForm((current) => ({ ...current, isPublished: checked }))
              }
            />
          </div>

          {actionError ? <FeedbackMessage variant="error">{actionError}</FeedbackMessage> : null}
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button type="button" variant="pill" disabled={isPending} onClick={onSubmit}>
            {isPending ? 'Enregistrement...' : form.isNew && form.isPublished ? 'Publier' : 'Enregistrer'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
