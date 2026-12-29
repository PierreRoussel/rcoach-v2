import { Flag, Hand, Mic, MicOff, UserX, Video, VideoOff } from 'lucide-react'
import { useState } from 'react'

import { ClassSheet } from '@/components/group-class/ClassSheet'
import { ReportSheet } from '@/components/group-class/live/ReportSheet'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import type { LiveRoom } from '@/hooks/useLiveRoom'
import type { LiveAction, LivePerson } from '@/lib/group-class/live/types'

/** Ce que le coach peut faire pour une personne. Retirer demande une confirmation. */
export function PersonSheet({
  room,
  person,
  pending,
  onAct,
  onClose,
}: {
  room: LiveRoom
  person: LivePerson
  pending: boolean
  onAct: (action: LiveAction) => void
  onClose: () => void
}) {
  const [step, setStep] = useState<'actions' | 'remove' | 'report'>('actions')
  const [block, setBlock] = useState(false)
  const { booking_id, name } = person
  const run = (action: LiveAction) => {
    onAct(action)
    onClose()
  }

  if (step === 'report') return <ReportSheet room={room} person={person} onClose={onClose} />

  if (step === 'remove') {
    return (
      <ClassSheet
        open
        onOpenChange={(open) => !open && onClose()}
        title={`Retirer ${name} ?`}
        description="Cette personne sort aussitôt et ne peut plus revenir à cette séance."
      >
        {person.guest ? null : (
          <label htmlFor="person-block" className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px]">
            <Checkbox id="person-block" checked={block} onCheckedChange={(value) => setBlock(value === true)} />
            <span>
              <span className="block font-bold">Bloquer pour tous mes cours</span>
              <span className="block text-[13px] text-text2">Ses autres réservations avec vous sont annulées.</span>
            </span>
          </label>
        )}
        <Button
          variant="destructive"
          disabled={pending}
          onClick={() => run({ action: 'remove', input: { booking_id, block } })}
        >
          <UserX className="size-[18px]" aria-hidden />
          Retirer du cours
        </Button>
        <Button variant="tonal" onClick={() => setStep('actions')}>
          Retour
        </Button>
      </ClassSheet>
    )
  }

  return (
    <ClassSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={name}
      description={[
        person.guest ? 'Sans compte' : '',
        person.hand_at ? 'main levée' : '',
        person.camera ? 'caméra active' : 'sans caméra',
        person.mic ? 'micro ouvert' : 'micro coupé',
      ]
        .filter(Boolean)
        .join(', ')
        .replace(/^./, (letter) => letter.toUpperCase())}
    >
      <Button
        variant="pill"
        disabled={pending}
        onClick={() => run({ action: 'mic', input: { booking_id, open: !person.mic_open } })}
      >
        {person.mic_open ? <MicOff className="size-5" aria-hidden /> : <Mic className="size-5" aria-hidden />}
        {person.mic_open ? 'Couper son micro' : 'Ouvrir son micro'}
      </Button>
      {person.hand_at ? (
        <Button variant="tonal" disabled={pending} onClick={() => run({ action: 'lower_hand', input: { booking_id } })}>
          <Hand className="size-[18px]" aria-hidden />
          Baisser sa main
        </Button>
      ) : null}
      {person.camera || person.camera_blocked ? (
        <Button
          variant="tonal"
          disabled={pending}
          onClick={() => run({ action: 'camera', input: { booking_id, blocked: !person.camera_blocked } })}
        >
          {person.camera_blocked ? (
            <Video className="size-[18px]" aria-hidden />
          ) : (
            <VideoOff className="size-[18px]" aria-hidden />
          )}
          {person.camera_blocked ? 'Autoriser de nouveau sa caméra' : 'Couper sa caméra'}
        </Button>
      ) : null}
      <Button variant="tonal" onClick={() => setStep('report')}>
        <Flag className="size-[18px]" aria-hidden />
        Signaler un comportement
      </Button>
      <Button variant="tonal" className="text-destructive" onClick={() => setStep('remove')}>
        <UserX className="size-[18px]" aria-hidden />
        Retirer du cours
      </Button>
      <Button variant="ghost" onClick={onClose}>
        Fermer
      </Button>
    </ClassSheet>
  )
}
