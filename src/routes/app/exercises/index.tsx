import { createFileRoute, Link } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { Pencil, Plus } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { PageHeader, Pill } from '@/design-system'
import {
  filterExercises,
  useAllExercises,
  useCreateExercise,
} from '@/hooks/useExercises'
import { MUSCLE_GROUP_LABELS } from '@/lib/stats/muscle-groups'
import {
  groupExercisesByFamily,
} from '@/lib/workout/exercise-equipment-family'
import { EQUIPMENT, EQUIPMENT_V2, MUSCLE_GROUPS, inferExerciseMeta } from '@/lib/workout/exercise-meta'
import { EditExerciseDialog } from '@/components/workout/EditExerciseDialog'
import { ExistingMovementHint } from '@/components/workout/ExistingMovementHint'
import type { Exercise } from '@/lib/graphql/operations'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { resolveUserExerciseCatalog } from '@/lib/workout/exercise-forks'

import { EQUIPMENT_LABELS, formatEquipmentOptionsSubtitle } from '@/lib/workout/exercise-labels'
import { describeActionError } from '@/lib/ui/query-error'

/** Base actuelle : les valeurs v2 seraient refusées par la contrainte d'options. */
const CREATABLE_EQUIPMENT = EQUIPMENT.filter(
  (item) => !(EQUIPMENT_V2 as readonly string[]).includes(item),
)

export const Route = createFileRoute('/app/exercises/')({
  component: ExercisesPage,
})

function ExercisesPage() {
  const { user } = useAuth()
  const { data: rawExercises = [], isLoading, error } = useAllExercises()
  const exercises = useMemo(
    () => resolveUserExerciseCatalog(rawExercises, user?.id),
    [rawExercises, user?.id],
  )
  const [editing, setEditing] = useState<Exercise | null>(null)
  const createExercise = useCreateExercise()
  const [query, setQuery] = useState('')
  const [muscleGroup, setMuscleGroup] = useState<string>('all')
  const [name, setName] = useState('')
  const [muscle, setMuscle] = useState<string>('full_body')
  const [equipment, setEquipment] = useState<string>('other')
  const [formError, setFormError] = useState<string | null>(null)
  const [formSuccess, setFormSuccess] = useState<string | null>(null)

  const filteredGroups = useMemo(
    () => groupExercisesByFamily(filterExercises(exercises, query, muscleGroup)),
    [exercises, query, muscleGroup],
  )

  const publicCount = exercises.filter((exercise) => exercise.is_public).length
  const personalCount = exercises.length - publicCount

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault()
    setFormError(null)
    setFormSuccess(null)

    const trimmed = name.trim()
    if (!trimmed) {
      setFormError('Le nom est obligatoire.')
      return
    }

    const inferred = inferExerciseMeta(trimmed)

    try {
      await createExercise.mutateAsync({
        name: trimmed,
        muscle_group: muscle || inferred.muscle_group,
        equipment: equipment || inferred.equipment,
        is_public: false,
      })
      setFormSuccess(`Exercice "${trimmed}" ajouté à votre catalogue.`)
      setName('')
    } catch {
      setFormError('Impossible de créer cet exercice.')
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Catalogue"
        title="Exercices"
        description="Bibliothèque complète, filtres rapides et ajout d'exercices personnels."
      />

      <div className="grid grid-cols-2 gap-3">
        <Pill tone="primary">{publicCount} publics</Pill>
        <Pill tone="purple">{personalCount} persos</Pill>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="font-display font-bold">Recherche</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Input
            placeholder="Rechercher…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setMuscleGroup('all')}>
              <Pill tone={muscleGroup === 'all' ? 'primary' : 'default'}>Tous</Pill>
            </button>
            {MUSCLE_GROUPS.map((group) => (
              <button key={group} type="button" onClick={() => setMuscleGroup(group)}>
                <Pill tone={muscleGroup === group ? 'secondary' : 'default'}>
                  {MUSCLE_GROUP_LABELS[group]}
                </Pill>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="font-display font-bold">Ajouter un exercice</CardTitle>
          <CardDescription>
            Les métadonnées sont pré-remplies depuis le nom si possible.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-3" onSubmit={handleCreate}>
            <div className="space-y-2">
              <Label htmlFor="exerciseName">Nom</Label>
              <Input
                id="exerciseName"
                value={name}
                onChange={(event) => {
                  const value = event.target.value
                  setName(value)
                  const inferred = inferExerciseMeta(value)
                  setMuscle(inferred.muscle_group)
                  setEquipment(inferred.equipment)
                }}
                placeholder="Ex: Incline Dumbbell Press"
              />
            </div>
            <ExistingMovementHint
              name={name}
              catalog={exercises}
              onUse={(exercise) => {
                setQuery(exercise.name_fr ?? exercise.name)
                setMuscleGroup('all')
                setName('')
              }}
            />
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="muscle">Muscle</Label>
                <NativeSelect
                  id="muscle"
                  value={muscle}
                  onChange={(event) => setMuscle(event.target.value)}
                >
                  {MUSCLE_GROUPS.map((group) => (
                    <option key={group} value={group}>
                      {group}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-2">
                <Label htmlFor="equipment">Equipement</Label>
                <NativeSelect
                  id="equipment"
                  value={equipment}
                  onChange={(event) => setEquipment(event.target.value)}
                >
                  {CREATABLE_EQUIPMENT.map((item) => (
                    <option key={item} value={item}>
                      {EQUIPMENT_LABELS[item]}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            </div>
            <Button type="submit" variant="pill" disabled={createExercise.isPending}>
              <Plus className="size-4" />
              {createExercise.isPending ? 'Création…' : 'Ajouter'}
            </Button>
            {formError ? <FormMessage>{formError}</FormMessage> : null}
            {formSuccess ? (
              <p className="text-sm text-secondary-foreground">{formSuccess}</p>
            ) : null}
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="font-display font-bold">
            {filteredGroups.length} résultats
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Chargement…</p>
          ) : null}
          {error ? (
            <p className="text-sm text-destructive">
              {describeActionError(error, 'Erreur de chargement')}
            </p>
          ) : null}
          <ul className="max-h-[28rem] space-y-2 overflow-y-auto">
            {filteredGroups.map((group) => {
              const isPersonal = group.variants.some((variant) => !variant.is_public)
              return (
                <li
                  key={group.familyKey}
                  className="flex items-center justify-between rounded-xl bg-surface2 px-3 py-2.5"
                >
                  <div>
                    <p className="font-medium">{group.baseLabel}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatEquipmentOptionsSubtitle(group.variants[0]!)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {group.variants.some((variant) => variant.forked_from_id) ? (
                      <Pill tone="accent">Modifié</Pill>
                    ) : isPersonal ? (
                      <Pill tone="purple">Perso</Pill>
                    ) : null}
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`Modifier ${group.baseLabel}`}
                      onClick={() => setEditing(group.variants[0] ?? null)}
                    >
                      <Pencil className="size-4" />
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
          <Button variant="soft" className="mt-4" asChild>
            <Link to="/app/workout/active">Démarrer une séance</Link>
          </Button>
        </CardContent>
      </Card>
      <EditExerciseDialog
        exercise={editing}
        onOpenChange={(open) => {
          if (!open) setEditing(null)
        }}
      />
    </div>
  )
}
