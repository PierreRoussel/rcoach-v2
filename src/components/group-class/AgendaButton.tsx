import { CalendarPlus } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { saveAgendaFile } from '@/lib/group-class/agenda'
import type { PublicSession } from '@/lib/group-class/types'
import { isShareCancelled } from '@/lib/social/share-friend-code'

export function AgendaButton({
  sessions,
  title,
  coachName,
  className,
}: {
  sessions: PublicSession[]
  title: string
  coachName: string
  className?: string
}) {
  async function save() {
    try {
      await saveAgendaFile(sessions, { title, coach_name: coachName })
    } catch (error) {
      if (!isShareCancelled(error)) toast.error('Le fichier agenda n’a pas pu être créé. Réessaie.')
    }
  }
  return (
    <Button variant="tonal" className={className} onClick={() => void save()}>
      <CalendarPlus className="size-[18px]" aria-hidden />
      Ajouter à mon agenda
    </Button>
  )
}
