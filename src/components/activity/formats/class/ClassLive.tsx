import { useEffect, useRef, useState } from 'react'

import { Flower } from '@/components/activity/formats/class/Flower'
import { MOMENT } from '@/components/activity/formats/class/logic'
import type { LiveProps } from '@/components/activity/formats/contract'
import { LiveActionButton } from '@/components/activity/parts'
import { Button } from '@/components/ui/button'
import { formatClock } from '@/lib/activity/format'
import { activityMarks } from '@/lib/activity/session'
import { countLabel } from '@/lib/i18n/plural'

/** Écran presque éteint pour ne gêner personne ; un appui ou Échap rallume. */
function DimScreen({ seconds, onClose }: { seconds: number; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label="Écran tamisé"
      onClose={onClose}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-black p-0 text-white/60"
    >
      <button type="button" onClick={onClose} className="grid size-full place-content-center gap-2 text-center outline-none">
        <span className="text-[40px] font-semibold leading-none">{formatClock(seconds)}</span>
        <span className="text-base">Touche pour rallumer</span>
      </button>
    </dialog>
  )
}

export function ClassLive({ draft, seconds, paused, undoMark }: LiveProps) {
  const [dim, setDim] = useState(false)
  const moments = activityMarks(draft.events, MOMENT).length
  return (
    <>
      <div className="relative mx-auto aspect-square w-full max-w-[min(330px,46dvh)]">
        <Flower seconds={seconds} breathing={!paused} />
        <div className="absolute inset-0 grid place-items-center">
          <div className="grid size-[46%] place-content-center rounded-full bg-bg text-center">
            <p className="text-[36px] font-bold leading-none tracking-[-0.03em]">{formatClock(seconds)}</p>
          </div>
        </div>
      </div>
      <div className="flex flex-col items-center gap-2 text-center text-sm">
        <div className="flex min-h-11 items-center gap-1">
          <p className="text-text2" aria-live="polite">
            {moments > 0
              ? countLabel(moments, 'moment marqué', 'moments marqués')
              : 'Pose ton téléphone, tu noteras tout à la fin.'}
          </p>
          {moments > 0 ? (
            <Button type="button" variant="link" size="sm" aria-label="Annuler le dernier moment" onClick={() => undoMark(MOMENT)}>
              Annuler
            </Button>
          ) : null}
        </div>
        <Button type="button" variant="soft" size="sm" className="px-4" onClick={() => setDim(true)}>
          Tamiser l’écran
        </Button>
      </div>
      {dim ? <DimScreen seconds={seconds} onClose={() => setDim(false)} /> : null}
    </>
  )
}

export function ClassLiveAction({ mark, paused }: LiveProps) {
  return (
    <LiveActionButton disabled={paused} onClick={() => mark(MOMENT)}>
      Marquer
    </LiveActionButton>
  )
}
