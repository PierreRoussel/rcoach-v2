import { Button } from '@/components/ui/button'
import type { CycleGap } from '@/lib/cycle/cycle'
import { setPrivate, usePrivateStore } from '@/lib/cycle/private-store'
import { dayLabel } from '@/lib/cycle/view'

/** Un écart inhabituel pour elle : c'est elle qui dit s'il s'agit d'un oubli ou d'un vrai cycle. */
export function CycleGapCard({ gap }: { gap: CycleGap }) {
  const answers = usePrivateStore((state) => state.gapAnswers)
  const answer = (value: 'missed' | 'real') => void setPrivate({ gapAnswers: { ...answers, [gap.from]: value } })
  return (
    <section className="flex flex-col gap-3 rounded-[20px] bg-surface p-5">
      <h2 className="m-0 text-base font-bold">{gap.days} jours entre deux règles</h2>
      <p className="m-0 text-sm leading-[1.5] text-text2">
        Du {dayLabel(gap.from)} au {dayLabel(gap.to)}, c’est plus long que d’habitude pour vous. Avez-vous oublié d’en noter ?
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="tonal" onClick={() => answer('missed')}>Oui, un oubli</Button>
        <Button variant="tonal" onClick={() => answer('real')}>Non, c’est juste</Button>
      </div>
    </section>
  )
}
