import { Bug, Lightbulb } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useSubmitRoadmapFeedback } from '@/hooks/useRoadmap'
import {
  ROADMAP_CATEGORIES,
  findSimilarItems,
  validateSubmission,
  type RoadmapItem,
  type SubmissionDraft,
  type SubmissionKind,
} from '@/lib/roadmap/roadmap'
import { cn } from '@/lib/utils'

type RoadmapSubmitDialogProps = {
  kind: SubmissionKind | null
  items: readonly RoadmapItem[]
  onKindChange: (kind: SubmissionKind) => void
  onClose: () => void
  onOpenItem: (slug: string) => void
  onSubmitted: () => void
}

const EMPTY: Omit<SubmissionDraft, 'kind'> = {
  title: '',
  description: '',
  expected: '',
  category: 'application',
  screen: '',
}

export function RoadmapSubmitDialog({
  kind,
  items,
  onKindChange,
  onClose,
  onOpenItem,
  onSubmitted,
}: RoadmapSubmitDialogProps) {
  const [fields, setFields] = useState(EMPTY)
  const [showErrors, setShowErrors] = useState(false)
  const submit = useSubmitRoadmapFeedback()

  const reset = () => {
    setFields(EMPTY)
    setShowErrors(false)
  }
  const close = () => {
    reset()
    onClose()
  }

  const draft: SubmissionDraft = { kind: kind ?? 'idea', ...fields }
  const errors = validateSubmission(draft)
  const similar = useMemo(
    () => (kind === 'idea' ? findSimilarItems(items, fields.title) : []),
    [items, kind, fields.title],
  )
  const set = (key: keyof typeof EMPTY) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setFields((current) => ({ ...current, [key]: event.target.value }))

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    if (Object.keys(errors).length > 0) {
      setShowErrors(true)
      return
    }
    submit.mutate(draft, {
      onSuccess: () => {
        toast.success(
          draft.kind === 'idea'
            ? 'Merci ! Ton idée sera relue par l’équipe avant d’apparaître sur la roadmap.'
            : 'Merci ! Ton signalement a bien été envoyé.',
        )
        reset()
        onSubmitted()
      },
      onError: (error) => toast.error(error.message || 'L’envoi a échoué, réessaie.'),
    })
  }

  const isIdea = draft.kind === 'idea'

  return (
    <Dialog open={kind !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-[560px]" data-testid="roadmap-submit">
        <DialogHeader>
          <DialogTitle>Ton retour compte</DialogTitle>
          <DialogDescription>
            {isIdea
              ? 'Propose une fonctionnalité qui te manque.'
              : 'Les signalements ne sont pas publics : seule l’équipe les lit.'}
          </DialogDescription>
        </DialogHeader>

        <div role="tablist" aria-label="Type de retour" className="grid grid-cols-2 rounded-full bg-surface2 p-1">
          {(
            [
              ['idea', 'Proposer une idée', Lightbulb],
              ['bug', 'Signaler un bug', Bug],
            ] as const
          ).map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={draft.kind === value}
              onClick={() => onKindChange(value)}
              className={cn(
                'flex items-center justify-center gap-1.5 rounded-full py-2 text-sm font-bold text-text2',
                draft.kind === value && 'bg-surface text-foreground shadow-sm',
              )}
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </button>
          ))}
        </div>

        <form id="roadmap-submit-form" onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="roadmap-title" className="text-sm font-bold">
              {isIdea ? 'Ton idée en une phrase' : 'Le problème en une phrase'}
            </label>
            <Input
              id="roadmap-title"
              value={fields.title}
              onChange={set('title')}
              maxLength={120}
              aria-invalid={showErrors && Boolean(errors.title)}
              aria-describedby={showErrors && errors.title ? 'roadmap-title-error' : undefined}
            />
            {showErrors && errors.title ? (
              <p id="roadmap-title-error" className="text-sm text-destructive">
                {errors.title}
              </p>
            ) : null}
            {similar.length > 0 ? (
              <div className="rounded-xl bg-prot/10 p-3 text-sm text-text2" data-testid="roadmap-similar">
                <p className="font-bold text-foreground">Ça ressemble à…</p>
                <ul className="mt-1 space-y-1">
                  {similar.map((item) => (
                    <li key={item.slug}>
                      <button
                        type="button"
                        className="text-left font-semibold text-brand-accent underline-offset-2 hover:underline"
                        onClick={() => onOpenItem(item.slug)}
                      >
                        {item.title} : vote plutôt pour celle-ci
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="roadmap-description" className="text-sm font-bold">
              {isIdea ? 'Quel problème veux-tu résoudre ?' : 'Ce qui s’est passé'}
            </label>
            <Textarea
              id="roadmap-description"
              value={fields.description}
              onChange={set('description')}
              maxLength={2000}
              rows={4}
              aria-invalid={showErrors && Boolean(errors.description)}
            />
            {showErrors && errors.description ? (
              <p className="text-sm text-destructive">{errors.description}</p>
            ) : null}
          </div>

          {isIdea ? (
            <fieldset className="flex flex-col gap-1.5">
              <legend className="mb-1.5 text-sm font-bold">Catégorie</legend>
              <div className="flex flex-wrap gap-2">
                {ROADMAP_CATEGORIES.map((category) => (
                  <button
                    key={category.value}
                    type="button"
                    aria-pressed={fields.category === category.value}
                    onClick={() => setFields((current) => ({ ...current, category: category.value }))}
                    className={cn(
                      'rounded-full border border-line px-3 py-1.5 text-sm text-text2',
                      fields.category === category.value && 'border-foreground bg-foreground text-background',
                    )}
                  >
                    {category.label}
                  </button>
                ))}
              </div>
            </fieldset>
          ) : (
            <>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="roadmap-expected" className="text-sm font-bold">
                  Ce que tu attendais
                </label>
                <Textarea id="roadmap-expected" value={fields.expected} onChange={set('expected')} rows={2} maxLength={2000} />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="roadmap-screen" className="text-sm font-bold">
                  Écran concerné
                </label>
                <Input id="roadmap-screen" value={fields.screen} onChange={set('screen')} maxLength={200} placeholder="Ex. : séance active, journal alimentaire" />
              </div>
              <p className="text-xs text-text3">La version de l’app et ton appareil sont joints automatiquement.</p>
            </>
          )}
        </form>

        <DialogFooter className="gap-2">
          <Button type="button" variant="ghost" onClick={close}>
            Annuler
          </Button>
          <Button type="submit" form="roadmap-submit-form" disabled={submit.isPending} className="px-6">
            {isIdea ? 'Envoyer mon idée' : 'Envoyer le signalement'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
