import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'

import { CatalogColorField } from '@/components/admin/catalog/CatalogColorField'
import { CatalogImageField } from '@/components/admin/catalog/CatalogImageField'
import { AdminDataTable, type AdminTableColumn } from '@/components/admin/AdminDataTable'
import { CatalogCover } from '@/components/catalog/CatalogCover'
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
import { Switch } from '@/components/ui/switch'
import { Pill } from '@/design-system'
import {
  CATALOG_V2_NOT_DEPLOYED,
  useAdminCatalogPresentation,
  useAdminCatalogTaxonomy,
  useDeleteCatalogCategory,
  useSaveCatalogCategory,
} from '@/hooks/useAdminCatalogTaxonomy'
import {
  categoryFormFromRow,
  emptyCategoryForm,
  validateCategoryForm,
  withTitle,
  type CategoryFormState,
} from '@/lib/catalog/admin-catalog-taxonomy-form'
import { formatSessionCount } from '@/lib/catalog/catalog-browse'
import type { CatalogCategoryRow } from '@/lib/graphql/operations'

/** Admin : catégories du catalogue (nom, emoji, couleur, bannière, ordre, publication). */
export function AdminCatalogCategoriesPanel() {
  const { data, isLoading, error } = useAdminCatalogTaxonomy()
  const { data: presentation } = useAdminCatalogPresentation()
  const save = useSaveCatalogCategory()
  const remove = useDeleteCatalogCategory()
  const [form, setForm] = useState<CategoryFormState | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const categories = data?.categories ?? []

  const counts = new Map<string, number>()
  for (const row of presentation?.values() ?? []) {
    if (row.category_slug) counts.set(row.category_slug, (counts.get(row.category_slug) ?? 0) + 1)
  }

  async function submit() {
    if (!form) return
    const result = validateCategoryForm(form, categories.map((row) => row.slug))
    if (!result.ok) {
      setActionError(result.error)
      return
    }
    try {
      await save.mutateAsync(result.value)
      setMessage(`Catégorie « ${result.value.title_fr} » enregistrée.`)
      setForm(null)
    } catch (saveError) {
      setActionError(saveError instanceof Error ? saveError.message : 'Enregistrement impossible.')
    }
  }

  async function handleDelete(row: CatalogCategoryRow) {
    const used = counts.get(row.slug) ?? 0
    const warning = used > 0 ? ` Ses ${formatSessionCount(used)} resteront publiées, sans catégorie.` : ''
    if (!window.confirm(`Supprimer la catégorie « ${row.title_fr} » ?${warning}`)) return
    setActionError(null)
    try {
      await remove.mutateAsync(row.slug)
      setMessage(`Catégorie « ${row.title_fr} » supprimée.`)
    } catch (deleteError) {
      setActionError(deleteError instanceof Error ? deleteError.message : 'Suppression impossible.')
    }
  }

  const columns: Array<AdminTableColumn<CatalogCategoryRow>> = [
    {
      id: 'visual',
      header: '',
      className: 'w-28',
      cell: (row) => (
        <CatalogCover fileId={row.banner_file_id} color={row.color} width={240} className="h-12 w-24 rounded-lg" />
      ),
    },
    {
      id: 'name',
      header: 'Catégorie',
      cell: (row) => (
        <div>
          <p className="font-display font-bold">
            {row.emoji ? `${row.emoji} ` : ''}
            {row.title_fr}
          </p>
          <p className="text-xs text-muted-foreground">{row.subtitle_fr ?? row.slug}</p>
        </div>
      ),
    },
    {
      id: 'count',
      header: 'Séances',
      cell: (row) => <span className="tabular-nums">{counts.get(row.slug) ?? 0}</span>,
    },
    {
      id: 'status',
      header: 'Statut',
      cell: (row) => (row.is_published ? <Pill tone="solid-primary">Visible</Pill> : <Pill tone="default">Masquée</Pill>),
    },
    {
      id: 'actions',
      header: '',
      className: 'w-24',
      cell: (row) => (
        <div className="flex justify-end gap-1">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={`Modifier ${row.title_fr}`}
            onClick={() => {
              setActionError(null)
              setForm(categoryFormFromRow(row))
            }}
          >
            <Pencil className="size-4" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={`Supprimer ${row.title_fr}`}
            disabled={remove.isPending}
            onClick={() => void handleDelete(row)}
          >
            <Trash2 className="size-4 text-destructive" />
          </Button>
        </div>
      ),
    },
  ]

  const nextOrder = categories.reduce((max, row) => Math.max(max, row.sort_order), 0) + 10

  return (
    <Card className="rounded-2xl border-border">
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle className="font-display font-black">Catégories</CardTitle>
          <CardDescription>
            Les chips et tuiles de l’accueil du catalogue. Une catégorie sans séance publiée n’apparaît pas.
          </CardDescription>
        </div>
        <Button
          type="button"
          variant="pill"
          size="sm"
          className="w-auto shrink-0"
          disabled={data?.deployed === false}
          onClick={() => {
            setActionError(null)
            setForm(emptyCategoryForm(nextOrder))
          }}
        >
          <Plus className="size-4" />
          Nouvelle catégorie
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        {data?.deployed === false ? <FeedbackMessage variant="error">{CATALOG_V2_NOT_DEPLOYED}</FeedbackMessage> : null}
        {message ? <FeedbackMessage variant="success">{message}</FeedbackMessage> : null}
        {actionError && !form ? <FeedbackMessage variant="error">{actionError}</FeedbackMessage> : null}
        {error ? <FeedbackMessage variant="error">{error.message}</FeedbackMessage> : null}
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Chargement…</p>
        ) : (
          <AdminDataTable columns={columns} rows={categories} getRowKey={(row) => row.slug} emptyMessage="Aucune catégorie." />
        )}
      </CardContent>

      <Dialog open={form != null} onOpenChange={(open) => !open && setForm(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display font-black">
              {form?.isNew ? 'Nouvelle catégorie' : 'Modifier la catégorie'}
            </DialogTitle>
            <DialogDescription>Nom, couleur et bannière affichés dans le catalogue.</DialogDescription>
          </DialogHeader>
          {form ? (
            <div className="space-y-4">
              <div className="grid grid-cols-[1fr_80px] gap-3">
                <div className="space-y-2">
                  <Label htmlFor="category-title">Nom</Label>
                  <Input
                    id="category-title"
                    value={form.title}
                    placeholder="Poids du corps"
                    onChange={(event) => setForm(withTitle(form, event.target.value))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="category-emoji">Emoji</Label>
                  <Input
                    id="category-emoji"
                    value={form.emoji}
                    maxLength={4}
                    placeholder="🤸"
                    onChange={(event) => setForm({ ...form, emoji: event.target.value })}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="category-slug">Identifiant (URL)</Label>
                <Input
                  id="category-slug"
                  value={form.slug}
                  disabled={!form.isNew}
                  onChange={(event) => setForm({ ...form, slug: event.target.value, slugEdited: true })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="category-subtitle">Sous-titre</Label>
                <Input
                  id="category-subtitle"
                  value={form.subtitle}
                  placeholder="Sans matériel, partout"
                  onChange={(event) => setForm({ ...form, subtitle: event.target.value })}
                />
              </div>
              <CatalogColorField value={form.color} onChange={(color) => setForm({ ...form, color })} />
              <CatalogImageField
                label="Bannière"
                hint="Format large (21:9), sans texte incrusté. Sans image, le dégradé de la couleur est utilisé."
                kind="banner"
                fileId={form.bannerFileId}
                color={form.color}
                onChange={(bannerFileId) => setForm({ ...form, bannerFileId })}
              />
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="category-order">Ordre</Label>
                  <Input
                    id="category-order"
                    type="number"
                    value={form.sortOrder}
                    onChange={(event) => setForm({ ...form, sortOrder: event.target.value })}
                  />
                </div>
                <div className="flex items-end justify-between gap-2 pb-2">
                  <Label htmlFor="category-published">Visible</Label>
                  <Switch
                    id="category-published"
                    checked={form.isPublished}
                    onCheckedChange={(isPublished) => setForm({ ...form, isPublished })}
                  />
                </div>
              </div>
              {actionError ? <FeedbackMessage variant="error">{actionError}</FeedbackMessage> : null}
            </div>
          ) : null}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => setForm(null)}>
              Annuler
            </Button>
            <Button type="button" variant="pill" className="sm:w-auto" disabled={save.isPending} onClick={() => void submit()}>
              {save.isPending ? 'Enregistrement…' : 'Enregistrer'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
