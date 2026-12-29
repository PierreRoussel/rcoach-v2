import { Ellipsis, Mic, MicOff, X } from 'lucide-react'

import { PeopleList, PersonRow } from '@/components/group-class/coach/people'
import { Button } from '@/components/ui/button'
import type { LivePerson } from '@/lib/group-class/live/types'

/** État d'une personne en quelques mots. */
function personNote(person: LivePerson): string {
  return [
    person.guest ? 'Sans compte' : '',
    person.mic ? 'Micro ouvert' : person.mic_open ? 'Micro autorisé' : '',
    person.camera_blocked ? 'Caméra coupée par vous' : person.camera ? '' : 'Sans caméra',
  ]
    .filter(Boolean)
    .join(', ')
}

export function PeoplePanel({
  people,
  pending,
  onOpenMic,
  onMuteAll,
  onSelect,
  onClose,
}: {
  people: LivePerson[]
  pending: boolean
  onOpenMic: (bookingId: string) => void
  onMuteAll: () => void
  onSelect: (bookingId: string) => void
  /** Panneau de droite sur ordinateur ; absent dans une feuille. */
  onClose?: () => void
}) {
  return (
    <section className="flex flex-col gap-3" aria-label="Présents">
      {onClose ? (
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold">Présents {people.length}</h2>
          <Button variant="ghost" size="icon" className="bg-transparent" aria-label="Fermer la liste" onClick={onClose}>
            <X className="size-5" aria-hidden />
          </Button>
        </div>
      ) : null}
      {people.length > 0 ? (
        <PeopleList>
          {people.map((person) => (
            <PersonRow
              key={person.booking_id}
              name={person.name}
              note={
                person.hand_at ? (
                  <span className="font-semibold text-brand-accent">Main levée</span>
                ) : (
                  personNote(person)
                )
              }
            >
              {person.hand_at ? (
                <Button
                  variant="tonal"
                  size="sm"
                  aria-label={`Ouvrir le micro de ${person.name}`}
                  disabled={pending}
                  onClick={() => onOpenMic(person.booking_id)}
                >
                  <Mic className="size-4" aria-hidden />
                  Ouvrir
                </Button>
              ) : null}
              <Button
                variant="ghost"
                size="icon"
                className="bg-transparent"
                aria-label={`Actions pour ${person.name}`}
                onClick={() => onSelect(person.booking_id)}
              >
                <Ellipsis className="size-5" aria-hidden />
              </Button>
            </PersonRow>
          ))}
        </PeopleList>
      ) : (
        <p className="text-sm text-text2">Personne pour l’instant.</p>
      )}
      {people.some((person) => person.mic_open) ? (
        <Button variant="tonal" size="sm" disabled={pending} onClick={onMuteAll}>
          <MicOff className="size-4" aria-hidden />
          Couper tous les micros
        </Button>
      ) : null}
    </section>
  )
}
