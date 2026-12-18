import { useMemo, useState } from 'react'
import { Save } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { ExerciseContentFields } from '@/components/workout/ExerciseContentFields'
import { Pill } from '@/design-system'
import { useAllExercises } from '@/hooks/useExercises'
import { useSaveExerciseEdit } from '@/hooks/useExerciseForks'
import type { Exercise } from '@/lib/graphql/operations'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { MUSCLE_GROUP_LABELS } from '@/lib/stats/muscle-groups'
import {
  diffExerciseFork,
  findUserFork,
  toForkValues,
  type ExerciseForkValues,
} from '@/lib/workout/exercise-forks'
import { EQUIPMENT_LABELS } from '@/lib/workout/exercise-labels'
import { EQUIPMENT, EQUIPMENT_V2, MUSCLE_GROUPS } from '@/lib/workout/exercise-meta'
import { EXERCISE_TRACKING_MODE_OPTIONS } from '@/lib/workout/exercise-tracking'
import { countLabel } from '@/lib/i18n/plural'

/** Base actuelle : les valeurs v2 seraient refusées par la contrainte d'options. */
const EDITABLE_EQUIPMENT = EQUIPMENT.filter(
  (item) => !(EQUIPMENT_V2 as readonly string[]).includes(item),
)

type EditExerciseDialogProps = {
  exercise: Exercise | null
  onOpenChange: (open: boolean) => void
  onSaved?: (exercise: Exercise) => void
}

/**
 * Modification d'un exercice. Sur un exercice public, l'utilisateur obtient sa
 * propre copie (les autres ne sont pas impactés) ; l'admin peut ensuite la valider
 * pour qu'elle devienne la version par défaut du catalogue.
 */
export function EditExerciseDialog({ exercise, onOpenChange, onSaved }: EditExerciseDialogProps) {
  const { user } = useAuth()
  const { data: catalog = [] } = useAllExercises()

  const existingFork = useMemo(
    () => (exercise?.is_public ? findUserFork(catalog, exercise.id, user?.id) : null),
    [catalog, exercise, user?.id],
  )
  const base = useMemo(() => {
    const baseId = existingFork ? exercise?.id : exercise?.forked_from_id
    return baseId ? catalog.find((item) => item.id === baseId) ?? null : null
  }, [catalog, exercise, existingFork])

  if (!exercise) {
    return null
  }

  const source = existingFork ?? exercise
  return (
    <EditExerciseForm
      key={`${source.id}:${source.fork_status ?? ''}`}
      exercise={exercise}
      source={source}
      existingFork={existingFork}
      base={base}
      onOpenChange={onOpenChange}
      onSaved={onSaved}
    />
  )
}

function EditExerciseForm({
  exercise,
  source,
  existingFork,
  base,
  onOpenChange,
  onSaved,
}: {
  exercise: Exercise
  source: Exercise
  existingFork: Exercise | null
  base: Exercise | null
  onOpenChange: (open: boolean) => void
  onSaved?: (exercise: Exercise) => void
}) {
  const save = useSaveExerciseEdit()
  const [values, setValues] = useState<ExerciseForkValues>(() => toForkValues(source))
  const [error, setError] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const isFork = Boolean(existingFork ?? exercise.forked_from_id)

  const changes = diffExerciseFork(base ?? exercise, values)

  const forkStatus = existingFork?.fork_status ?? exercise.fork_status ?? null

  function update<K extends keyof ExerciseForkValues>(key: K, value: ExerciseForkValues[K]) {
    setValues((current) => ({ ...current, [key]: value }))
  }

  function toggleSecondary(group: string) {
    const has = values.secondary_muscle_groups.includes(group)
    update(
      'secondary_muscle_groups',
      has
        ? values.secondary_muscle_groups.filter((item) => item !== group)
        : [...values.secondary_muscle_groups, group].sort(),
    )
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)

    const name = values.name.trim()
    if (!name && !values.name_fr) {
      setError('Le nom est obligatoire.')
      return
    }

    try {
      const saved = await save.mutateAsync({
        exercise,
        existingForkId: existingFork?.id ?? null,
        values: toForkValues({ ...values, name: name || values.name_fr || '' }),
      })
      onSaved?.(saved)
      onOpenChange(false)
    } catch {
      setError("Impossible d'enregistrer cet exercice.")
    }
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display font-black">Modifier l&apos;exercice</DialogTitle>
          <DialogDescription>
            {exercise.is_public || isFork
              ? 'Vos modifications créent votre propre version de cet exercice. Elles pourront être intégrées au catalogue commun après validation.'
              : 'Exercice personnel : les modifications sont appliquées directement.'}
          </DialogDescription>
        </DialogHeader>
        {forkStatus === 'pending' ? (
          <Pill tone="accent">Version perso · proposée au catalogue</Pill>
        ) : forkStatus === 'rejected' ? (
          <Pill tone="default">Version perso · non retenue pour le catalogue</Pill>
        ) : null}
        <form className="space-y-3" onSubmit={handleSubmit}>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="edit-exercise-name-fr">Nom (FR)</Label>
              <Input
                id="edit-exercise-name-fr"
                value={values.name_fr ?? ''}
                onChange={(event) => update('name_fr', event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-exercise-name">Nom (EN)</Label>
              <Input
                id="edit-exercise-name"
                value={values.name}
                onChange={(event) => update('name', event.target.value)}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="edit-exercise-muscle">Muscle principal</Label>
              <NativeSelect
                id="edit-exercise-muscle"
                value={values.muscle_group ?? ''}
                onChange={(event) => update('muscle_group', event.target.value)}
              >
                {MUSCLE_GROUPS.map((group) => (
                  <option key={group} value={group}>
                    {MUSCLE_GROUP_LABELS[group]}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-exercise-equipment">Équipement</Label>
              <NativeSelect
                id="edit-exercise-equipment"
                value={values.equipment ?? 'other'}
                onChange={(event) => update('equipment', event.target.value)}
              >
                {EDITABLE_EQUIPMENT.map((item) => (
                  <option key={item} value={item}>
                    {EQUIPMENT_LABELS[item]}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </div>
          <div className="space-y-2">
            <Label>Muscles secondaires</Label>
            <div className="flex flex-wrap gap-2">
              {MUSCLE_GROUPS.filter((group) => group !== values.muscle_group).map((group) => (
                <button
                  key={group}
                  type="button"
                  aria-pressed={values.secondary_muscle_groups.includes(group)}
                  onClick={() => toggleSecondary(group)}
                >
                  <Pill tone={values.secondary_muscle_groups.includes(group) ? 'secondary' : 'default'}>
                    {MUSCLE_GROUP_LABELS[group]}
                  </Pill>
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-exercise-tracking">Suivi</Label>
            <NativeSelect
              id="edit-exercise-tracking"
              value={values.tracking_mode ?? 'auto'}
              onChange={(event) => update('tracking_mode', event.target.value)}
            >
              {EXERCISE_TRACKING_MODE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </NativeSelect>
          </div>
          <ExerciseContentFields
            idPrefix="edit-exercise"
            description={values.description_fr ?? ''}
            onDescriptionChange={(value) => update('description_fr', value)}
            illustrationFileId={values.demo_poster_file_id}
            onIllustrationChange={(fileId) => update('demo_poster_file_id', fileId)}
            onUploadingChange={setUploading}
          />
          {isFork || exercise.is_public ? (
            <p className="text-xs text-muted-foreground">
              {changes.length === 0
                ? "Identique à l'exercice du catalogue."
                : `${countLabel(changes.length, 'différence')} avec l'exercice du catalogue.`}
            </p>
          ) : null}
          {error ? <FormMessage>{error}</FormMessage> : null}
          <Button
            type="submit"
            variant="pill"
            className="w-full"
            disabled={save.isPending || uploading || ((exercise.is_public || isFork) && changes.length === 0 && !existingFork)}
          >
            <Save className="size-4" />
            {save.isPending ? 'Enregistrement…' : 'Enregistrer'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
