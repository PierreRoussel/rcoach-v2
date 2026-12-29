import { CalendarPlus, ExternalLink } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { ClassSheet } from '@/components/group-class/ClassSheet'
import { Button } from '@/components/ui/button'
import { agendaEvent, saveAgendaFile } from '@/lib/group-class/agenda'
import { googleCalendarUrl, outlookCalendarUrl } from '@/lib/group-class/calendar-links'
import type { PublicSession } from '@/lib/group-class/types'
import { isShareCancelled } from '@/lib/social/share-friend-code'

/** Une date : choix de l'agenda. Plusieurs dates : un seul fichier, car un lien n'en porte qu'une. */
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
  const [open, setOpen] = useState(false)
  const events = sessions.map((session) => agendaEvent(session, { title, coach_name: coachName }))
  const [event] = events

  async function save() {
    try {
      await saveAgendaFile(events)
      setOpen(false)
    } catch (error) {
      if (!isShareCancelled(error)) toast.error('Le fichier agenda n’a pas pu être créé. Réessaie.')
    }
  }

  const calendarLink = (label: string, href: string) => (
    <Button variant="tonal" asChild>
      <a href={href} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)}>
        {label}
        <ExternalLink className="size-[18px]" aria-hidden />
        <span className="sr-only">(nouvel onglet)</span>
      </a>
    </Button>
  )

  return (
    <>
      <Button
        variant="tonal"
        className={className}
        onClick={() => (events.length === 1 ? setOpen(true) : void save())}
      >
        <CalendarPlus className="size-[18px]" aria-hidden />
        Ajouter à mon agenda
      </Button>
      {event && open ? (
        <ClassSheet
          open
          onOpenChange={setOpen}
          title="Ajouter à mon agenda"
          description="Si le coach change l’horaire, tu reçois un email : pense alors à corriger ton agenda."
        >
          {calendarLink('Google Agenda', googleCalendarUrl(event))}
          {calendarLink('Outlook', outlookCalendarUrl(event))}
          <Button variant="tonal" onClick={() => void save()}>
            Apple ou autre agenda
          </Button>
        </ClassSheet>
      ) : null}
    </>
  )
}
