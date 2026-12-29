import { toast } from 'sonner'

import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { useSetRpeEnabled } from '@/hooks/useProfile'
import { describeActionError } from '@/lib/ui/query-error'

/** Affiche ou masque la colonne RPE sans quitter la séance (même réglage que le profil). */
export function SessionRpeSwitch({ checked }: { checked: boolean }) {
  const setRpeEnabled = useSetRpeEnabled()

  return (
    <div className="flex shrink-0 items-center gap-2">
      <Label htmlFor="session-rpe" className="text-[13px] font-semibold text-text2">
        RPE
      </Label>
      <Switch
        id="session-rpe"
        aria-label="Suivi du RPE"
        checked={checked}
        onCheckedChange={(enabled) =>
          setRpeEnabled.mutate(enabled, {
            onError: (error) =>
              toast.error(describeActionError(error, 'Impossible de mettre à jour le suivi du RPE.')),
          })
        }
      />
    </div>
  )
}
