import { Link, useNavigate } from '@tanstack/react-router'
import { CalendarClock, Copy, MoreVertical, Share2 } from 'lucide-react'
import { useMemo, useState } from 'react'

import { TemplateShareDialog } from '@/components/workout/TemplateShareDialog'
import { TemplateLimitDialog } from '@/components/subscription/TemplateLimitDialog'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useEntitlement } from '@/hooks/useSubscription'
import {
  useDuplicateWorkoutTemplate,
  useWorkoutTemplate,
  useWorkoutTemplates,
} from '@/hooks/useWorkoutTemplates'
import { buildPlanningSearchParams } from '@/lib/schedule/planning-navigation'
import { waitForDialogClose } from '@/lib/router/dialog-navigation'
import {
  countActiveTemplates,
  countTemplateUsageFromWorkouts,
  rankTemplatesByUsage,
  resolveFrozenTemplateIds,
} from '@/lib/subscription/template-access'
import { FREE_WORKOUT_TEMPLATES } from '@/lib/subscription/entitlements'
import { useMyWorkouts } from '@/hooks/useWorkouts'

type TemplateEditorMenuProps = {
  templateId: string
  title: string
  shareToken?: string | null
}

export function TemplateEditorMenu({
  templateId,
  title,
  shareToken = null,
}: TemplateEditorMenuProps) {
  const navigate = useNavigate()
  const [shareDialogOpen, setShareDialogOpen] = useState(false)
  const [limitDialogOpen, setLimitDialogOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const { data: template } = useWorkoutTemplate(templateId)
  const duplicateTemplate = useDuplicateWorkoutTemplate()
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
            disabled={duplicateTemplate.isPending || !template}
            onClick={() => void handleDuplicate()}
          >
            <Copy className="size-4" />
            Dupliquer la séance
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
    </div>
  )
}
