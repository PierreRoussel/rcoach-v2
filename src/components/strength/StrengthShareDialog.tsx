import { useMemo, useState } from 'react'

import { StrengthStory } from '@/components/strength/StrengthStory'
import { StoryShareDrawer } from '@/components/workout/recap/StoryShareDrawer'
import type { StrengthLevels } from '@/lib/strength/strength-level'
import {
  buildStrengthStory,
  canShareRanking,
  type StrengthStoryMode,
} from '@/lib/strength/strength-story'

const SHARE_OPTIONS = {
  title: 'Mon niveau de force',
  filename: 'rcoach-niveau-force.png',
  // Aucun chiffre ici : le texte ne doit rien révéler de plus que l'image.
  text: 'Mon niveau de force sur RCoach. Et toi ? https://rcoach.fr',
}

type StrengthShareDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  levels: StrengthLevels
}

export function StrengthShareDialog({ open, onOpenChange, levels }: StrengthShareDialogProps) {
  const [mode, setMode] = useState<StrengthStoryMode>('loads')
  const rankingAvailable = canShareRanking(levels)
  const model = useMemo(() => buildStrengthStory(levels, mode, new Date()), [levels, mode])

  return (
    <StoryShareDrawer
      open={open}
      onOpenChange={onOpenChange}
      title="Partager mon niveau"
      description="Ni votre poids, ni votre sexe, ni votre âge n’apparaissent sur l’image."
      shareOptions={SHARE_OPTIONS}
      mode={mode}
      onModeChange={setMode}
      modes={[
        { value: 'loads', label: 'Charges' },
        { value: 'ranking', label: 'Classement', disabled: !rankingAvailable },
      ]}
      modeHint={
        rankingAvailable ? null : (
          <>
            Le classement s’affiche dès que vous dépassez 25&nbsp;% des compétiteurs de votre
            gabarit.
          </>
        )
      }
      model={model}
      renderStory={(ref) => <StrengthStory ref={ref} model={model} />}
    />
  )
}
