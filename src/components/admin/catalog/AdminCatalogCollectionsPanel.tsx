import { ArrowDown, ArrowUp, Pencil, Plus, Trash2, X } from 'lucide-react'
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
import { NativeSelect } from '@/components/ui/native-select'
import { Switch } from '@/components/ui/switch'
import { Pill } from '@/design-system'
import { useAdminCatalogTemplates } from '@/hooks/useAdminCatalogTemplates'
import {
  CATALOG_V2_NOT_DEPLOYED,
  useAdminCatalogTaxonomy,
  useDeleteCatalogCollection,
  useSaveCatalogCollection,
} from '@/hooks/useAdminCatalogTaxonomy'
import {
  collectionFormFromRow,
  displayEndDay,
  emptyCollectionForm,
  moveSlug,
  validateCollectionForm,
  withTitle,
  type CollectionFormState,
} from '@/lib/catalog/admin-catalog-taxonomy-form'
import { formatSessionCount } from '@/lib/catalog/catalog-browse'
import type { CatalogCollectionRow } from '@/lib/graphql/operations'

function formatWindow(row: CatalogCollectionRow): string {
  const fmt = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
  const start = row.starts_at ? fmt(row.starts_at.slice(0, 10)) : null
  const end = row.ends_at ? fmt(displayEndDay(row.ends_at)) : null
  if (start && end) return `du ${start} au ${end}`
  if (start) return `à partir du ${start}`
  if (end) return `jusqu’au ${end}`
  return 'Permanente'
}

/** Admin : collections éditoriales = bannières du carrousel + liste ordonnée de séances. */
export function AdminCatalogCollectionsPanel() {
  const { data, isLoading, error } = useAdminCatalogTaxonomy()
  const { data: templates = [] } = useAdminCatalogTemplates()
  const save = useSaveCatalogCollection()
  const remove = useDeleteCatalogCollection()
  const [form, setForm] = useState<CollectionFormState | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const collections = data?.collections ?? []
  const titleBySlug = new Map(templates.map((row) => [row.slug, row.title_fr]))

  async function submit() {
    if (!form) return
    const result = validateCollectionForm(form, collections.map((row) => row.slug))
    if (!result.ok) {
      setActionError(result.error)
      return
    }
    try {
      await save.mutateAsync(result.value)
      setMessage(`Collection « ${result.value.object.title_fr} » enregistrée.`)
      setForm(null)
    } catch (saveError) {
      setActionError(saveError instanceof Error ? saveError.message : 'Enregistrement impossible.')
    }
  }

  async function handleDelete(row: CatalogCollectionRow) {
    if (!window.confirm(`Supprimer la collection « ${row.title_fr} » ? Les séances restent dans le catalogue.`)) return
    try {
      await remove.mutateAsync(row.slug)
      setMessage(`Collection « ${row.title_fr} » supprimée.`)
    } catch (deleteError) {
      setActionError(deleteError instanceof Error ? deleteError.message : 'Suppression impossible.')
    }
  }

  const columns: Array<AdminTableColumn<CatalogCollectionRow>> = [
    {
      id: 'visual',
      header: '',
      className: 'w-32',
      cell: (row) => (
        <CatalogCover fileId={row.banner_file_id} color={row.color} width={320} className="aspect-[21/9] w-28 rounded-lg" />
      ),
    },
    {
      id: 'name',
      header: 'Collection',
      cell: (row) => (
        <div>
          <p className="font-display font-bold">{row.title_fr}</p>
          <p className="text-xs text-muted-foreground">
            {formatSessionCount(row.items.length)} · {formatWindow(row)}
          </p>
        </div>
      ),
    },
    {
      id: 'status',
      header: 'Statut',
      cell: (row) => (row.is_published ? <Pill tone="solid-primary">Publiée</Pill> : <Pill tone="default">Brouillon</Pill>),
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
              setForm(collectionFormFromRow(row))
            }}
          >
            <Pencil className="size-4" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={`Supprimer ${row.title_fr}`}
            onClick={() => void handleDelete(row)}
          >
            <Trash2 className="size-4 text-destructive" />
          </Button>
        </div>
      ),
    },
  ]

  const nextOrder = collections.reduce((max, row) => Math.max(max, row.sort_order), 0) + 10
  const available = templates.filter((row) => !form?.templateSlugs.includes(row.slug))

  return (
    <Card className="rounded-2xl border-border">
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle className="font-display font-black">Collections & bannières</CardTitle>
          <CardDescription>
            Chaque collection publiée devient une bannière du carrousel en haut du catalogue, dans sa période de
            diffusion.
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
            setForm(emptyCollectionForm(nextOrder))
          }}
        >
          <Plus className="size-4" />
          Nouvelle collection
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
          <AdminDataTable columns={columns} rows={collections} getRowKey={(row) => row.slug} emptyMessage="Aucune collection." />
        )}
      </CardContent>

      <Dialog open={form != null} onOpenChange={(open) => !open && setForm(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-display font-black">
              {form?.isNew ? 'Nouvelle collection' : 'Modifier la collection'}
            </DialogTitle>
            <DialogDescription>Textes de la bannière, visuel, période de diffusion et séances.</DialogDescription>
          </DialogHeader>
          {form ? (
            <div className="grid gap-5 md:grid-cols-2">
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="collection-kicker">Surtitre</Label>
                  <Input
                    id="collection-kicker"
                    value={form.kicker}
                    placeholder="Collection du mois"
                    onChange={(event) => setForm({ ...form, kicker: event.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="collection-title">Titre</Label>
                  <Input
                    id="collection-title"
                    value={form.title}
                    placeholder="Brûle en 20 minutes"
                    onChange={(event) => setForm(withTitle(form, event.target.value))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="collection-subtitle">Sous-titre</Label>
                  <Input
                    id="collection-subtitle"
                    value={form.subtitle}
                    placeholder="6 séances HIIT sans matériel"
                    onChange={(event) => setForm({ ...form, subtitle: event.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="collection-cta">Bouton</Label>
                    <Input
                      id="collection-cta"
                      value={form.ctaLabel}
                      placeholder="Découvrir"
                      onChange={(event) => setForm({ ...form, ctaLabel: event.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="collection-slug">Identifiant</Label>
                    <Input
                      id="collection-slug"
                      value={form.slug}
                      disabled={!form.isNew}
                      onChange={(event) => setForm({ ...form, slug: event.target.value, slugEdited: true })}
                    />
                  </div>
                </div>
                <CatalogColorField value={form.color} onChange={(color) => setForm({ ...form, color })} />
                <CatalogImageField
                  label="Bannière"
                  hint="Format 21:9, sujet à droite : le texte s’affiche en bas à gauche."
                  kind="banner"
                  fileId={form.bannerFileId}
                  color={form.color}
                  onChange={(bannerFileId) => setForm({ ...form, bannerFileId })}
                />
              </div>
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="collection-start">Début</Label>
                    <Input
                      id="collection-start"
                      type="date"
                      value={form.startsOn}
                      onChange={(event) => setForm({ ...form, startsOn: event.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="collection-end">Fin (incluse)</Label>
                    <Input
                      id="collection-end"
                      type="date"
                      value={form.endsOn}
                      onChange={(event) => setForm({ ...form, endsOn: event.target.value })}
                    />
                  </div>
                </div>
                <p className="-mt-2 text-xs text-muted-foreground">Laissez vide pour une collection permanente.</p>

                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium">Séances ({form.templateSlugs.length})</legend>
                  <ol className="m-0 list-none space-y-1.5 p-0">
                    {form.templateSlugs.map((slug, index) => (
                      <li key={slug} className="flex items-center gap-1 rounded-lg border border-border px-2 py-1.5 text-sm">
                        <span className="w-5 text-muted-foreground tabular-nums">{index + 1}.</span>
                        <span className="min-w-0 flex-1 truncate">{titleBySlug.get(slug) ?? slug}</span>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="size-7"
                          aria-label="Monter"
                          disabled={index === 0}
                          onClick={() => setForm({ ...form, templateSlugs: moveSlug(form.templateSlugs, slug, -1) })}
                        >
                          <ArrowUp className="size-4" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="size-7"
                          aria-label="Descendre"
                          disabled={index === form.templateSlugs.length - 1}
                          onClick={() => setForm({ ...form, templateSlugs: moveSlug(form.templateSlugs, slug, 1) })}
                        >
                          <ArrowDown className="size-4" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="size-7"
                          aria-label={`Retirer ${titleBySlug.get(slug) ?? slug}`}
                          onClick={() =>
                            setForm({ ...form, templateSlugs: form.templateSlugs.filter((value) => value !== slug) })
                          }
                        >
                          <X className="size-4" />
                        </Button>
                      </li>
                    ))}
                  </ol>
                  <NativeSelect
                    aria-label="Ajouter une séance"
                    value=""
                    onChange={(event) => {
                      const slug = event.target.value
                      if (slug) setForm({ ...form, templateSlugs: [...form.templateSlugs, slug] })
                    }}
                  >
                    <option value="">+ Ajouter une séance…</option>
                    {available.map((row) => (
                      <option key={row.slug} value={row.slug}>
                        {row.title_fr}
                        {row.is_published ? '' : ' (brouillon)'}
                      </option>
                    ))}
                  </NativeSelect>
                </fieldset>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="collection-order">Ordre</Label>
                    <Input
                      id="collection-order"
                      type="number"
                      value={form.sortOrder}
                      onChange={(event) => setForm({ ...form, sortOrder: event.target.value })}
                    />
                  </div>
                  <div className="flex items-end justify-between gap-2 pb-2">
                    <Label htmlFor="collection-published">Publiée</Label>
                    <Switch
                      id="collection-published"
                      checked={form.isPublished}
                      onCheckedChange={(isPublished) => setForm({ ...form, isPublished })}
                    />
                  </div>
                </div>
              </div>
              {actionError ? (
                <FeedbackMessage variant="error" className="md:col-span-2">
                  {actionError}
                </FeedbackMessage>
              ) : null}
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
