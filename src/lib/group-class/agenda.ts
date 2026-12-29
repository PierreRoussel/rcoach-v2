import { saveFile } from '@/lib/device/save-file'
import { buildIcs } from '@/lib/group-class/ics'
import { placeLine } from '@/lib/group-class/labels'
import type { PublicSession } from '@/lib/group-class/types'
import { resolvePublicAppOrigin } from '@/lib/app/public-origin'

/** Un seul fichier pour toutes les dates : l'agenda les importe d'un coup. */
export async function saveAgendaFile(
  sessions: PublicSession[],
  groupClass: { title: string; coach_name: string },
): Promise<void> {
  const ics = buildIcs(
    sessions.map((session) => {
      const url = `${resolvePublicAppOrigin()}/app/cours/${session.id}`
      return {
        sessionId: session.id,
        title: groupClass.title,
        startsAt: session.starts_at,
        endsAt: session.ends_at,
        location: session.online ? 'En visio' : placeLine(session),
        description: `Avec ${groupClass.coach_name || 'ton coach'}. Réservation : ${url}`,
        url,
      }
    }),
  )
  await saveFile({
    bytes: new TextEncoder().encode(ics),
    filename: 'cours-rcoach.ics',
    mimeType: 'text/calendar',
    shareTitle: 'Ajouter à mon agenda',
  })
}
