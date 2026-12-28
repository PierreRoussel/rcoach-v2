import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { FullPageDialog } from '@/components/ui/full-page-dialog'
import { DisplayExerciseName } from '@/components/workout/DisplayExerciseName'
import { ExerciseSetsEditor } from '@/components/workout/ExerciseSetsEditor'
import { useAthleteLastLoads } from '@/hooks/useAthleteLastLoads'
import type { PlannedLine } from '@/lib/schedule/planned-loads'
import { describeActionError } from '@/lib/ui/query-error'

type PlannedLoadsDialogProps = {
  title: string
  description: string
  /** Séries affichées à l'ouverture (déjà adaptées le cas échéant). */
  lines: PlannedLine[]
  onSave: (lines: PlannedLine[]) => Promise<unknown>
  onClose: () => void
  /** Revenir aux charges du modèle (proposé seulement si la date est déjà adaptée). */
  onReset?: () => Promise<unknown>
  /** Client du coach : affiche ses dernières charges sur chaque exercice. */
  athleteId?: string | null
}

/** Séries, répétitions et charges d'une seule date ; le modèle n'est jamais modifié. */
export function PlannedLoadsDialog({
  title,
  description,
  lines: initialLines,
  onSave,
  onClose,
  onReset,
  athleteId = null,
}: PlannedLoadsDialogProps) {
  const lastLoadsFor = useAthleteLastLoads(athleteId, initialLines)
  const [lines, setLines] = useState(initialLines)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(action: () => Promise<unknown>) {
    setPending(true)
    setError(null)
    try {
      await action()
      onClose()
    } catch (actionError) {
      setError(describeActionError(actionError, 'Enregistrement impossible.'))
      setPending(false)
    }
  }

  return (
    <FullPageDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={title}
      description={description}
      footer={
        <div className="space-y-2">
          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
          <Button type="button" variant="pill" disabled={pending} onClick={() => void run(() => onSave(lines))}>
            {pending ? 'Enregistrement…' : 'Enregistrer pour cette date'}
          </Button>
          {onReset ? (
            <Button type="button" variant="ghost" className="w-full" disabled={pending} onClick={() => void run(onReset)}>
              Revenir aux charges du modèle
            </Button>
          ) : null}
        </div>
      }
    >
      <div className="space-y-4">
        {lines.map((line, index) =>
          line.sets.length > 0 ? (
            <section
              key={index}
              className="space-y-3 rounded-[20px] bg-surface p-4"
              data-testid="planned-loads-exercise"
            >
              <h3 className="text-base font-bold">
                <DisplayExerciseName name={line.exerciseName ?? 'Exercice'} exerciseId={line.exerciseId} />
              </h3>
              <ExerciseSetsEditor
                line={line}
                position={index}
                lastLoads={lastLoadsFor(line)}
                onChange={(sets) =>
                  setLines((current) => current.map((item, i) => (i === index ? { ...item, sets } : item)))
                }
              />
            </section>
          ) : null,
        )}
        {lines.every((line) => line.sets.length === 0) ? (
          <p className="text-sm text-text2">Cette séance n’a pas de séries à adapter.</p>
        ) : null}
      </div>
    </FullPageDialog>
  )
}
