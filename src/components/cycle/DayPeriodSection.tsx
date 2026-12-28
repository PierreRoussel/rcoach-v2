import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { toast } from 'sonner'

import { PeriodDrop } from '@/components/cycle/PeriodDrop'
import { Button } from '@/components/ui/button'
import { setPrivate } from '@/lib/cycle/private-store'
import { periodToExtend } from '@/lib/cycle/periods'
import { endPeriod, startPeriod, useCycleView } from '@/lib/cycle/view'

export function DayPeriodSection({ dateKey }: { dateKey: string }) {
  const { visible, today, markerFor, current, periods } = useCycleView()
  if (!visible || dateKey > today) return null
  const noted = markerFor(dateKey) === 'noted'
  const recent = noted ? undefined : periodToExtend(periods, dateKey)
  const undo = (message: string) =>
    toast(message, { action: { label: 'Annuler', onClick: () => void setPrivate({ periods }) } })

  return (
    <section className="space-y-2">
      <p className="text-xs font-semibold tracking-[0.12em] text-text2 uppercase">Cycle</p>
      {noted ? (
        <p className="m-0 flex min-h-11 items-center gap-2 text-[15px] font-semibold"><PeriodDrop kind="noted" /> Règles notées</p>
      ) : null}
      {recent ? (
        <Button variant="tonal" className="w-full" onClick={() => { void endPeriod(recent.start, dateKey); undo('Durée des règles corrigée.') }}>
          Mes règles ont duré jusqu’à ce jour
        </Button>
      ) : !noted ? (
        <Button variant="tonal" className="w-full" onClick={() => { void startPeriod(dateKey); undo('Règles notées.') }}>
          {dateKey === today ? 'Mes règles ont commencé' : 'Mes règles ont commencé ce jour'}
        </Button>
      ) : current && dateKey >= current.start ? (
        <Button variant="tonal" className="w-full" onClick={() => { void endPeriod(current.start, dateKey); undo('Fin des règles notée.') }}>Règles terminées</Button>
      ) : null}
      <Link to="/app/suivi" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-brand-accent no-underline">
        Ouvrir Mon cycle <ChevronRight className="size-4" aria-hidden />
      </Link>
    </section>
  )
}
