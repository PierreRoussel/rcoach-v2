import { Trash2, X } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer'
import { Input } from '@/components/ui/input'
import { periodError, sortPeriods } from '@/lib/cycle/periods'
import { setPrivate, usePrivateStore, type Period } from '@/lib/cycle/private-store'
import { keyOf } from '@/lib/cycle/view'

function PeriodForm({ period, onDone }: { period: Period; onDone: () => void }) {
  const id = useId()
  const periods = usePrivateStore((state) => state.periods)
  const [start, setStart] = useState(period.start)
  const [end, setEnd] = useState(period.end ?? '')
  const [error, setError] = useState<string | null>(null)
  const today = keyOf(new Date())
  const others = periods.filter((other) => other.start !== period.start)

  function apply(next: Period[], message: string) {
    void setPrivate({ periods: next })
    toast(message, { action: { label: 'Annuler', onClick: () => void setPrivate({ periods }) } })
    onDone()
  }

  function save() {
    const next = { start, end: end || null }
    const problem = periodError(others, next, today)
    if (problem) setError(problem)
    else apply(sortPeriods([...others, next]), 'Dates corrigées.')
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          <label htmlFor={`${id}-start`} className="text-[13px] text-text2">Premier jour</label>
          <Input id={`${id}-start`} type="date" max={today} value={start} className="px-3" aria-invalid={error != null} onChange={(e) => { setStart(e.target.value); setError(null) }} />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <label htmlFor={`${id}-end`} className="text-[13px] text-text2">Dernier jour</label>
          <Input id={`${id}-end`} type="date" min={start} max={today} value={end} className="px-3" aria-invalid={error != null} onChange={(e) => { setEnd(e.target.value); setError(null) }} />
        </div>
      </div>
      {error ? <p role="alert" className="m-0 text-sm text-destructive">{error}</p> : null}
      <Button variant="pill" onClick={save}>Enregistrer</Button>
      <Button variant="ghost" className="text-destructive" onClick={() => apply(others, 'Règles supprimées.')}>
        <Trash2 className="size-[18px]" strokeWidth={1.75} aria-hidden /> Supprimer ces règles
      </Button>
    </>
  )
}

export function PeriodEditSheet({ period, onClose }: { period: Period | null; onClose: () => void }) {
  return (
    <Drawer open={period != null} onOpenChange={(open) => { if (!open) onClose() }}>
      <DrawerContent className="rounded-t-[24px]! border-0 bg-surface pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto flex w-full max-w-lg flex-col gap-3 px-5 pt-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <DrawerTitle className="text-[22px] font-bold tracking-[-0.01em]">Corriger ces règles</DrawerTitle>
              <DrawerDescription className="mt-1 text-text2">Laissez le dernier jour vide si elles sont en cours.</DrawerDescription>
            </div>
            <Button size="icon-tonal" variant="ghost" className="text-foreground" aria-label="Fermer" onClick={onClose}>
              <X className="size-5" strokeWidth={1.75} />
            </Button>
          </div>
          {period ? <PeriodForm key={period.start} period={period} onDone={onClose} /> : null}
        </div>
      </DrawerContent>
    </Drawer>
  )
}
