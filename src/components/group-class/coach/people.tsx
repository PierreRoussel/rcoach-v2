import { Check, UserMinus } from 'lucide-react'
import { useState, type ReactNode } from 'react'

import { PersonAvatar } from '@/components/group-class/class-ui'
import { Button } from '@/components/ui/button'
import { Pill } from '@/design-system'
import { formatDay, formatTime } from '@/lib/group-class/format'
import type { Attendee } from '@/lib/group-class/types'
import { cn } from '@/lib/utils'

/** « lundi 11 janvier ». */
const day = (iso: string, timeZone: string) => formatDay(iso, timeZone, { year: false })

export function bookedNote(attendee: Attendee, timeZone: string): string {
  if (attendee.attendance_source === 'qr') return 'Arrivée par QR'
  if (attendee.live_seconds) return `${Math.round(attendee.live_seconds / 60)}\u00a0min dans le live`
  return attendee.promoted_at
    ? `Liste d’attente, place obtenue ${day(attendee.promoted_at, timeZone)}`
    : ''
}

export function leftNote(attendee: Attendee, timeZone: string): string {
  const at = attendee.cancelled_at
  if (attendee.status === 'removed_by_coach') {
    return `Retiré par vous${at ? ` ${day(at, timeZone)}` : ''}. Ne peut plus réserver cette séance.`
  }
  if (attendee.status === 'expired') return 'N’a pas obtenu de place.'
  if (attendee.status === 'cancelled_by_coach') return 'Annulée par le coach'
  const when = at ? ` ${day(at, timeZone)} à ${formatTime(at, timeZone)}` : ''
  return `Annulée${when}, ${attendee.late_cancel ? 'tardive' : 'à temps'}`
}

export function PersonRow({
  name,
  note,
  guest = false,
  children,
}: {
  name: string
  /** Sans compte RCoach. */
  guest?: boolean
  note?: ReactNode
  children?: ReactNode
}) {
  return (
    <li className="flex min-h-16 items-center gap-3 border-t border-line py-2">
      <PersonAvatar name={name} />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-[15px] font-bold">
          <span className="truncate">{name}</span>
          {guest ? (
            <Pill tone="accent" className="shrink-0">
              Invité
            </Pill>
          ) : null}
        </p>
        {note ? <p className="text-[13px] leading-snug text-text2">{note}</p> : null}
      </div>
      {children}
    </li>
  )
}

/** Première ligne sans filet, sur une ou deux colonnes. */
export function PeopleList({ columns = false, children }: { columns?: boolean; children: ReactNode }) {
  return (
    <ul
      className={cn(
        'grid grid-cols-1 [&>li:first-child]:border-t-0',
        columns && 'md:grid-cols-2 md:gap-x-5 md:[&>li:nth-child(2)]:border-t-0',
      )}
    >
      {children}
    </ul>
  )
}

/** Un appui marque « Payé », un autre l'annule. */
export function PaidButton({
  attendee,
  disabled,
  onChange,
}: {
  attendee: Attendee
  disabled?: boolean
  onChange: (paid: boolean) => void
}) {
  const paid = attendee.payment_status === 'paid'
  return (
    <Button
      variant="tonal"
      size="sm"
      className={cn('shrink-0', paid && 'bg-soft-secondary text-soft-secondary-fg')}
      aria-pressed={paid}
      aria-label={`${attendee.name} : payé`}
      disabled={disabled}
      onClick={() => onChange(!paid)}
    >
      {paid ? <Check className="size-4" aria-hidden /> : null}
      Payé
    </Button>
  )
}

export function paymentNote(attendee: Attendee): ReactNode {
  if (attendee.payment_status === 'paid') return null
  return attendee.payment_status === 'declared' ? (
    <span className="font-semibold text-flame">À vérifier : dit avoir payé</span>
  ) : (
    'À payer'
  )
}

/** Réservation qui ne tient plus : ce que la personne avait réglé. */
export function formerPaymentNote(attendee: Attendee): string {
  if (attendee.payment_status === 'paid') return 'Avait payé.'
  return attendee.payment_status === 'declared' ? 'Dit avoir payé.' : ''
}

export function RemoveButton({
  name,
  disabled,
  onClick,
}: {
  name: string
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <Button
      variant="ghost"
      size="icon"
      className="shrink-0 bg-transparent"
      aria-label={`Retirer ${name}`}
      disabled={disabled}
      onClick={onClick}
    >
      <UserMinus className="size-[18px]" aria-hidden />
    </Button>
  )
}

/** Longue liste repliée derrière « Voir les 22 personnes ». */
export function FoldedPeople<T>({
  items,
  limit = 4,
  moreLabel,
  children,
}: {
  items: T[]
  limit?: number
  moreLabel: string
  children: (item: T) => ReactNode
}) {
  const [all, setAll] = useState(false)
  return (
    <>
      <PeopleList>{(all ? items : items.slice(0, limit)).map(children)}</PeopleList>
      {!all && items.length > limit ? <TextAction onClick={() => setAll(true)}>{moreLabel}</TextAction> : null}
    </>
  )
}

export function TextAction({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-h-11 self-start text-sm font-bold text-brand-accent outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus"
    >
      {children}
    </button>
  )
}
