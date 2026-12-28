import { useMemo, useState } from 'react'

import { WeekStory } from '@/components/stats/WeekStory'
import { StoryShareDrawer } from '@/components/workout/recap/StoryShareDrawer'
import type { PersonalRecordHit } from '@/lib/stats/personal-records'
import type { RecapWeek } from '@/lib/stats/recap-week'
import type { WeekNutrition, WeekTraining } from '@/lib/stats/week-recap'
import {
  buildWeekStory,
  canShareFood,
  FOOD_MIN_DAYS,
  type WeekStoryMode,
} from '@/lib/stats/week-story'

const SHARE_OPTIONS = {
  title: 'Ma semaine',
  filename: 'rcoach-semaine.png',
  // Aucun chiffre ici : le texte ne doit rien révéler de plus que l'image.
  text: 'Ma semaine d’entraînement sur RCoach. Et la tienne ? https://rcoach.fr',
}

type WeekShareDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  week: RecapWeek
  training: WeekTraining
  /** null : historique illisible, l'image se partage sans records. */
  records: PersonalRecordHit[] | null
  /** null : repas illisibles ou absents. */
  nutrition: WeekNutrition | null
  recordName: (hit: PersonalRecordHit) => string
}

/** À monter avec une nouvelle `key` à chaque ouverture : le choix revient alors à « Séances ». */
export function WeekShareDialog({
  open,
  onOpenChange,
  week,
  training,
  records,
  nutrition,
  recordName,
}: WeekShareDialogProps) {
  const [mode, setMode] = useState<WeekStoryMode>('training')
  const foodAvailable = canShareFood(nutrition)
  const model = useMemo(
    () => buildWeekStory({ week, training, records, nutrition, mode, recordName }),
    [mode, nutrition, recordName, records, training, week],
  )

  return (
    <StoryShareDrawer
      open={open}
      onOpenChange={onOpenChange}
      title="Partager ma semaine"
      description="Le poids et les calories n’apparaissent jamais sur l’image."
      shareOptions={SHARE_OPTIONS}
      mode={mode}
      onModeChange={setMode}
      modes={[
        { value: 'training', label: 'Séances' },
        { value: 'food', label: 'Avec l’alimentation', disabled: !foodAvailable },
      ]}
      modeHint={
        foodAvailable
          ? null
          : nutrition == null
            ? 'Vos repas ne sont pas disponibles pour le moment.'
            : `L’alimentation peut être ajoutée à partir de ${FOOD_MIN_DAYS} jours de repas suivis dans la semaine.`
      }
      model={model}
      renderStory={(ref) => <WeekStory ref={ref} model={model} />}
    />
  )
}
