import type { Exercise } from '@/lib/graphql/operations'
import { defaultLineEquipment, exerciseInstanceKey } from '@/lib/workout/exercise-instance-key'
import { formatEquipmentLabel } from '@/lib/workout/exercise-labels'

/** Clé de ligne picker : mouvement × équipement de la ligne. */
export function exerciseSearchRowKey(exercise: Pick<Exercise, 'id' | 'equipment' | 'equipment_options'>) {
  return exerciseInstanceKey(exercise.id, exercise.equipment ?? defaultLineEquipment(exercise))
}

/** « Déjà ajouté (Barre, Haltères) » — le mouvement reste sélectionnable. */
export function formatAlreadyAddedLabel(equipments: readonly string[] | undefined): string | null {
  if (!equipments || equipments.length === 0) {
    return null
  }
  const labels = equipments
    .map((equipment) => formatEquipmentLabel(equipment))
    .filter((label): label is string => Boolean(label))
  return labels.length > 0 ? `Déjà ajouté (${labels.join(', ')})` : 'Déjà ajouté'
}
