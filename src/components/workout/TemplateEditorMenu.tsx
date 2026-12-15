import { Link, useNavigate } from '@tanstack/react-router'
import { CalendarClock, Copy, MoreVertical, Share2, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'

import { TemplateShareDialog } from '@/components/workout/TemplateShareDialog'
import { TemplateLimitDialog } from '@/components/subscription/TemplateLimitDialog'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useEntitlement } from '@/hooks/useSubscription'
import {
  useDeleteWorkoutTemplate,
  useDuplicateWorkoutTemplate,
  useWorkoutTemplate,
  useWorkoutTemplates,
} from '@/hooks/useWorkoutTemplates'
import { buildPlanningSearchParams } from '@/lib/schedule/planning-navigation'
import {
  openDialogAfterMenuClose,
  waitForDialogClose,
} from '@/lib/router/dialog-navigation'
import {
  countActiveTemplates,
  countTemplateUsageFromWorkouts,
  rankTemplatesByUsage,
  resolveFrozenTemplateIds,
} from '@/lib/subscription/template-access'
import { FREE_WORKOUT_TEMPLATES } from '@/lib/subscription/entitlements'
import { cn } from '@/lib/utils'
import { useMyWorkouts } from '@/hooks/useWorkouts'

type TemplateEditorMenuProps = {
  templateId: string
  title: string
  shareToken?: string | null
  onDeleted?: () => void
}

export function TemplateEditorMenu({
  templateId,
  title,
  shareToken = null,
  onDeleted,
}: TemplateEditorMenuProps) {
  const navigate = useNavigate()
  const [shareDialogOpen, setShareDialogOpen] = useState(false)
  const [limitDialogOpen, setLimitDialogOpen] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const { data: template } = useWorkoutTemplate(templateId)
  const duplicateTemplate = useDuplicateWorkoutTemplate()
  const deleteTemplate = useDeleteWorkoutTemplate()
  const { entitled: hasUnlimitedTemplates, isPremium } =
    useEntitlement('unlimited_templates')
  const { data: templates } = useWorkoutTemplates()
  const { data: workouts = [] } = useMyWorkouts()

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

  async function handleDuplicate() {
    if (!template) {
      setError('Modèle introuvable.')
      return
    }

    if (atTemplateLimit) {
      setMenuOpen(false)
      setLimitDialogOpen(true)
      return
    }

    setError(null)
    try {
      const created = await duplicateTemplate.mutateAsync(template)
      setMenuOpen(false)
      await waitForDialogClose()
      await navigate({
        to: '/app/sessions/$templateId',
        params: { templateId: created.id },
        viewTransition: false,
      })
    } catch (duplicateError) {
      setError(
        duplicateError instanceof Error
          ? duplicateError.message
          : 'Impossible de dupliquer la séance.',
      )
    }
  }

  async function handleDelete() {
    setError(null)
    try {
      await deleteTemplate.mutateAsync(templateId)
      setDeleteDialogOpen(false)
      setMenuOpen(false)
      await waitForDialogClose()
      if (onDeleted) {
        onDeleted()
        return
      }
      await navigate({
        to: '/app/sessions',
        search: { tab: 'catalog' },
        viewTransition: false,
      })
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : 'Impossible de supprimer le modèle.',
      )
    }
  }

  const isBusy = duplicateTemplate.isPending || deleteTemplate.isPending

  return (
    <div className="relative shrink-0">
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="rounded-full"
            aria-label="Actions du modèle"
          >
            <MoreVertical className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem onClick={() => setShareDialogOpen(true)}>
            <Share2 className="size-4" />
            Partager le modèle
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link
              to="/app/planning"
              search={buildPlanningSearchParams({
                templateId,
                title,
                openScheduleForm: true,
              })}
            >
              <CalendarClock className="size-4" />
              Programmer une recurrence
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={isBusy || !template}
            onClick={() => void handleDuplicate()}
          >
            <Copy className="size-4" />
            Dupliquer la séance
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={isBusy}
            className="text-destructive focus:text-destructive"
            onSelect={(event) => {
              event.preventDefault()
              openDialogAfterMenuClose(setMenuOpen, setDeleteDialogOpen)
            }}
          >
            <Trash2 className="size-4" />
            Supprimer le modèle
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {error ? (
        <p
          className="absolute right-0 top-full z-20 mt-1 w-56 text-right text-xs text-destructive"
          role="alert"
        >
          {error}
        </p>
      ) : null}

      <TemplateShareDialog
        open={shareDialogOpen}
        onOpenChange={setShareDialogOpen}
        template={{ id: templateId, name: title, share_token: shareToken }}
      />
      <TemplateLimitDialog open={limitDialogOpen} onOpenChange={setLimitDialogOpen} />

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer ce modèle ?</AlertDialogTitle>
            <AlertDialogDescription>
              « {title || 'Ce modèle'} » sera définitivement supprimé. Les séances
              programme qui l’utilisent seront aussi retirées.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteTemplate.isPending}>
              Annuler
            </AlertDialogCancel>
            <Button
              type="button"
              disabled={deleteTemplate.isPending}
              className={cn(
                buttonVariants(),
                'bg-destructive text-destructive-foreground hover:bg-destructive/90',
              )}
              onClick={() => void handleDelete()}
            >
              {deleteTemplate.isPending ? 'Suppression...' : 'Supprimer'}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
