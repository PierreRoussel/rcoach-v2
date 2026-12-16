import { useMemo, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import type { Exercise } from '@/lib/graphql/operations'
import { rankCandidates } from '@/lib/session-import/resolve-exercises'
import type { ReviewItem } from '@/lib/session-import/to-template-draft'
import { resolveExerciseDisplayName } from '@/lib/workout/translate-exercise-name'

type Props = {
  item: ReviewItem | null
  catalog: Exercise[]
  isCreating: boolean
  onClose: () => void
  onPick: (exercise: Exercise) => void
  onCreate: (name: string) => void
  onIgnore: () => void
}

export function ImportExerciseChoiceSheet({
  item,
  catalog,
  isCreating,
  onClose,
  onPick,
  onCreate,
  onIgnore,
}: Props) {
  const [query, setQuery] = useState('')
  const effectiveQuery = query.trim() || item?.imported.raw_name || ''

  const results = useMemo(() => {
    if (!item) return []
    if (!query.trim()) return item.resolution.candidates.map((candidate) => candidate.exercise)
    return rankCandidates(effectiveQuery, catalog, 8).map((candidate) => candidate.exercise)
  }, [catalog, effectiveQuery, item, query])

  return (
    <Sheet
      open={item != null}
      onOpenChange={(open) => {
        if (!open) {
          setQuery('')
          onClose()
        }
      }}
    >
      <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-[20px] px-5 pb-8">
        <SheetHeader className="px-0">
          <SheetTitle>Choisir l&apos;exercice</SheetTitle>
          <SheetDescription>Lu dans la source : « {item?.imported.raw_name} »</SheetDescription>
        </SheetHeader>
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Rechercher dans le catalogue"
          aria-label="Rechercher un exercice"
        />
        <ul className="mt-3 space-y-2" data-testid="import-choice-results">
          {results.map((exercise) => (
            <li key={exercise.id}>
              <button
                type="button"
                className="w-full rounded-[12px] bg-surface2 px-4 py-3 text-left text-sm font-semibold"
                onClick={() => {
                  setQuery('')
                  onPick(exercise)
                }}
              >
                {resolveExerciseDisplayName(exercise, 'fr')}
                {exercise.muscle_group ? (
                  <span className="block text-xs font-normal text-text2">{exercise.muscle_group}</span>
                ) : null}
              </button>
            </li>
          ))}
          {results.length === 0 ? (
            <li className="text-sm text-text2">Aucun exercice proche dans le catalogue.</li>
          ) : null}
        </ul>
        <div className="mt-4 flex flex-col gap-2">
          <Button
            variant="tonal"
            disabled={isCreating || !item}
            onClick={() => item && onCreate(item.imported.raw_name)}
          >
            {isCreating ? 'Création…' : `Créer « ${item?.imported.raw_name ?? ''} » (exercice perso)`}
          </Button>
          <Button variant="ghost" onClick={onIgnore}>
            Ignorer cette ligne
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}
