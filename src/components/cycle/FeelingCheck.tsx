import { ChevronRight, Frown, Meh, Smile } from 'lucide-react'
import { toast } from 'sonner'

import { setPrivate, usePrivateStore, type Feeling } from '@/lib/cycle/private-store'
import { keyOf } from '@/lib/cycle/view'
import { cn } from '@/lib/utils'

const FACES = [
  { value: 'good', label: 'En forme', Icon: Smile },
  { value: 'ok', label: 'Moyen', Icon: Meh },
  { value: 'low', label: 'Pas top', Icon: Frown },
] as const

export function FeelingCheck({ onAdjust }: { onAdjust: () => void }) {
  const { ready, feeling, feelingDate, feelingHidden } = usePrivateStore()
  const today = keyOf(new Date())
  const value = feelingDate === today ? feeling : null
  if (!ready || feelingHidden) return null

  function choose(next: Feeling) {
    if (next === value) {
      void setPrivate({ feeling: null })
      return
    }
    void setPrivate({ feeling: next, feelingDate: today, feelingIgnored: 0 })
    if (next !== 'good') onAdjust()
  }

  return (
    <div className="flex flex-col gap-2.5 border-t border-line pt-3">
      <div className="flex items-center justify-between">
        <h2 id="feeling-title" className="m-0 text-[15px] font-bold">Comment vous sentez-vous ?</h2>
        <button
          type="button"
          className="-mr-2 min-h-11 px-2 text-sm font-semibold text-brand-accent"
          onClick={() => {
            void setPrivate({ feelingHidden: true })
            toast('Question masquée. Réglage dans Profil.', { action: { label: 'Annuler', onClick: () => void setPrivate({ feelingHidden: false }) } })
          }}
        >
          Masquer
        </button>
      </div>
      <div role="group" aria-labelledby="feeling-title" className="grid grid-cols-3 gap-2.5">
        {FACES.map(({ value: face, label, Icon }) => (
          <button
            key={face}
            type="button"
            aria-pressed={value === face}
            onClick={() => choose(face)}
            className={cn(
              'flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-2xl border-[1.5px] border-transparent bg-surface2 text-[13px] font-semibold transition-transform active:scale-[0.97] motion-reduce:active:scale-100',
              value === face && 'border-accent-ui',
            )}
          >
            <Icon className="size-6" strokeWidth={1.75} aria-hidden />
            {label}
          </button>
        ))}
      </div>
      {value === 'good' ? <p className="m-0 text-sm text-text2">Parfait, on garde le programme.</p> : null}
      {value && value !== 'good' ? (
        <button type="button" onClick={onAdjust} className="flex min-h-11 items-center gap-1 self-start text-sm font-semibold text-brand-accent">
          Ajuster la séance <ChevronRight className="size-4" aria-hidden />
        </button>
      ) : null}
    </div>
  )
}
