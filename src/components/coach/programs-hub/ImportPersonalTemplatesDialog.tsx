import { Check, Copy } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useDuplicateWorkoutTemplate, useWorkoutTemplates } from '@/hooks/useWorkoutTemplates'
import { countLabel } from '@/lib/i18n/plural'
import { describeActionError } from '@/lib/ui/query-error'

/**
 * Copie des séances perso du coach vers sa bibliothèque coach.
 * L'original reste dans l'app ; la copie ne sert qu'aux programmes.
 */
export function ImportPersonalTemplatesDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { data: personal = [], isLoading } = useWorkoutTemplates({
    scope: 'personal',
    enabled: open,
  })
  const duplicate = useDuplicateWorkoutTemplate({ scope: 'coach', keepName: true })
  const [copied, setCopied] = useState<Set<string>>(new Set())
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function handleCopy(templateId: string) {
    const template = personal.find((item) => item.id === templateId)
    if (!template) {
      return
    }
    setError(null)
    setBusyId(templateId)
    try {
      await duplicate.mutateAsync(template)
      setCopied((current) => new Set(current).add(templateId))
    } catch (copyError) {
      setError(describeActionError(copyError, 'Copie impossible.'))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setCopied(new Set())
          setError(null)
        }
        onOpenChange(next)
      }}
    >
      <DialogContent className="flex max-h-[85dvh] w-full max-w-lg flex-col gap-0 overflow-hidden rounded-[20px] border-0 bg-surface p-0 shadow-none">
        <DialogHeader className="shrink-0 space-y-1 border-b border-line px-5 py-4 pr-12 text-left">
          <DialogTitle className="text-base font-bold">Copier depuis mes séances</DialogTitle>
          <DialogDescription className="text-[13px] text-text2">
            Vos séances perso restent dans l’app ; une copie rejoint la bibliothèque coach.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
          {isLoading ? <p className="px-2 text-sm text-text2">Chargement…</p> : null}
          {!isLoading && personal.length === 0 ? (
            <p className="px-2 text-sm text-text2">Aucune séance perso à copier.</p>
          ) : null}
          <ul className="space-y-1">
            {personal.map((template) => {
              const done = copied.has(template.id)
              return (
                <li
                  key={template.id}
                  className="flex min-h-14 items-center gap-3 rounded-[12px] px-2 py-1.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-text">{template.name}</p>
                    <p className="text-[13px] tabular-nums text-text2">
                      {countLabel(template.workout_template_exercises.length, 'exercice')}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="soft"
                    size="sm"
                    className="h-11 shrink-0"
                    disabled={done || busyId != null}
                    onClick={() => void handleCopy(template.id)}
                  >
                    {done ? <Check className="size-4 text-sage" /> : <Copy className="size-4" />}
                    {done ? 'Copiée' : busyId === template.id ? 'Copie…' : 'Copier'}
                  </Button>
                </li>
              )
            })}
          </ul>
          {error ? (
            <p className="px-2 pt-2 text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  )
}
