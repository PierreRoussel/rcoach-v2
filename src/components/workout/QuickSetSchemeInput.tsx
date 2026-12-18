import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/field-error'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { TemplateSetDraft } from '@/hooks/useWorkoutTemplates'
import { parseQuickSetScheme } from '@/lib/session-import/quick-sets'
import { fieldErrorProps } from '@/lib/ui/field-error'

const QUICK_SETS_ERROR = 'Format non compris : essayez 4x8, 4x8-12 ou 3x10 @ 60 kg.'

/** Saisie rapide « séries × reps » : remplace les séries de l'exercice en une ligne. */
export function QuickSetSchemeInput({
  id,
  defaultRestSeconds,
  onApply,
}: {
  id: string
  defaultRestSeconds: number
  onApply: (sets: TemplateSetDraft[]) => void
}) {
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)

  function apply() {
    const sets = parseQuickSetScheme(value, defaultRestSeconds)
    if (!sets) {
      setError(QUICK_SETS_ERROR)
      return
    }
    setError(null)
    setValue('')
    onApply(sets)
  }

  return (
    <form
      className="space-y-1"
      onSubmit={(event) => {
        event.preventDefault()
        event.stopPropagation()
        apply()
      }}
    >
      <Label htmlFor={id} className="text-sm text-text2">
        Saisie rapide
      </Label>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          value={value}
          onChange={(event) => {
            setValue(event.target.value)
            if (error) setError(null)
          }}
          placeholder="4x8-12 @ 60 kg"
          autoComplete="off"
          enterKeyHint="done"
          className="h-11 min-w-0 flex-1 text-sm md:h-9"
          {...fieldErrorProps(id, error)}
        />
        <Button
          type="submit"
          variant="soft"
          size="sm"
          className="min-h-11 w-auto md:min-h-9"
          disabled={!value.trim()}
        >
          Appliquer
        </Button>
      </div>
      <FieldError fieldId={id}>{error}</FieldError>
    </form>
  )
}
